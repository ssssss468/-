require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { PgDialect } = require('drizzle-orm/pg-core');
const { DeliveryDirectoryService } = require('../server/modules/delivery/directory.service.ts');
const { ArchiveService } = require('../server/modules/delivery/legacy/modules/archive/archive.service.ts');
const { serviceProvider, staff } = require('../server/modules/delivery/legacy/database/schema.ts');

function row(id, admissionStatus, status = 'active') {
  return {
    id, providerNo: 'BASE-' + id, name: id, admissionStatus, status,
    providerType: 'construction_unit', createdAt: new Date('2026-12-16T00:00:00Z'),
  };
}

function memoryDatabase(initial = []) {
  const providers = initial.map(item => ({ ...item }));
  const predicates = [];
  const dialect = new PgDialect();
  const database = {
    insert(table) {
      return { values(values) {
        assert.equal(table, serviceProvider);
        return { async onConflictDoUpdate() {
          for (const input of values) {
            const existing = providers.find(item => item.id === input.id);
            if (existing) Object.assign(existing, input);
            else providers.push({ ...input, createdAt: new Date('2026-12-16T00:00:00Z') });
          }
        } };
      } };
    },
    select(selection) {
      return { from(table) {
        let items = table === serviceProvider ? [...providers] : [];
        let pageSize = items.length;
        const result = () => selection && table !== staff ? [{ value: items.length }] : items;
        const chain = {
          where(predicate) {
            if (table === serviceProvider && predicate) {
              const query = dialect.sqlToQuery(predicate);
              predicates.push(query);
              if (query.sql.includes('"status" =')) items = items.filter(item => item.status === query.params[0]);
              else if (query.sql.includes('"status" in')) items = items.filter(item => query.params.includes(item.status));
              else throw Error('Unexpected provider predicate ' + query.sql);
            }
            return chain;
          },
          orderBy() { return chain; },
          limit(value) { pageSize = value; return chain; },
          offset(value) { return Promise.resolve(items.slice(value, value + pageSize)); },
          groupBy() { return Promise.resolve([]); },
          then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject); },
        };
        return chain;
      } };
    },
  };
  return { database, providers, predicates };
}

test('正式Base准入选项同步为合法枚举，暂停合作保持暂停与停用，重复同步修正旧镜像', async () => {
  const { database, providers } = memoryDatabase();
  const baseProviders = [
    { record_id: 'recApproved', fields: { 服务商名称: '正式已准入', 准入状态: '已准入' } },
    { record_id: 'recPending', fields: { 服务商名称: '正式待准入', 准入状态: '待准入' } },
    { record_id: 'recSuspended', fields: { 服务商名称: '正式暂停', 准入状态: '暂停合作' } },
  ];
  const base = { search: async key => ({ items: key === 'providers' ? baseProviders : [] }) };
  const directory = new DeliveryDirectoryService(base, database);
  await directory.ensure();
  assert.deepEqual(providers.map(item => [item.name, item.admissionStatus, item.status]), [
    ['正式已准入', 'approved', 'active'],
    ['正式待准入', 'pending', 'disabled'],
    ['正式暂停', 'suspended', 'disabled'],
  ]);
  providers[0].admissionStatus = 'admitted';
  providers[2].admissionStatus = 'pending';
  await new DeliveryDirectoryService(base, database).ensure();
  assert.equal(providers.length, 3);
  assert.equal(providers[0].admissionStatus, 'approved');
  assert.equal(providers[2].admissionStatus, 'suspended');
});

test('存量admitted列表及候选读回approved，既有暂停淘汰状态保持原含义', async () => {
  const { database } = memoryDatabase([
    row('old-approved', 'admitted'), row('approved', 'approved'), row('pending', 'pending'),
    row('suspended', 'suspended', 'disabled'), row('eliminated', 'eliminated', 'disabled'),
  ]);
  const service = new ArchiveService(database);
  const list = await service.listProviders({ page: 1, pageSize: 20 });
  assert.deepEqual(list.items.map(item => [item.id, item.admissionStatus]), [
    ['old-approved', 'approved'], ['approved', 'approved'], ['pending', 'pending'],
    ['suspended', 'suspended'], ['eliminated', 'eliminated'],
  ]);
  const options = await service.listProviderOptions();
  assert.deepEqual(options.map(item => [item.id, item.admissionStatus]), [
    ['old-approved', 'approved'], ['approved', 'approved'], ['pending', 'pending'],
  ]);
  assert.equal(list.total, 5);
});

test('停用列表条件同时包含新disabled与存量inactive，计数分页一致且候选排除二者', async () => {
  const { database, predicates } = memoryDatabase([
    row('old-suspended', 'suspended', 'inactive'),
    row('new-suspended', 'suspended', 'disabled'),
    row('active', 'admitted'),
  ]);
  const service = new ArchiveService(database);
  const list = await service.listProviders({ status: 'disabled', page: 2, pageSize: 1 });
  assert.equal(list.total, 2);
  assert.equal(list.items.length, 1);
  assert.equal(list.items[0].id, 'new-suspended');
  assert.equal(list.items[0].status, 'disabled');
  assert.deepEqual(predicates[0], predicates[1]);
  assert.deepEqual(predicates[0].params, ['disabled', 'inactive']);
  const all = await service.listProviders({ page: 1, pageSize: 20 });
  assert.equal(all.items.find(item => item.id === 'old-suspended').status, 'disabled');
  assert.deepEqual((await service.listProviderOptions()).map(item => item.id), ['active']);
  assert.equal((await service.listProviders({ status: 'active' })).total, 1);
  assert.equal((await service.listProviders({ status: 'inactive' })).total, 2);
});
