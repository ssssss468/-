require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { PgDialect } = require('drizzle-orm/pg-core');
const { ArchiveService } = require('../server/modules/delivery/legacy/modules/archive/archive.service.ts');
const { serviceProvider, staff } = require('../server/modules/delivery/legacy/database/schema.ts');

function fixture(kind, number, beforeUpdate = () => {}) {
  const provider = kind === 'provider';
  const table = provider ? serviceProvider : staff;
  const numberKey = provider ? 'providerNo' : 'staffNo';
  const current = number === null ? null : { id: 'fixture-id', [numberKey]: number, name: '原名称', status: 'active' };
  const state = { current, writes: 0, predicates: [] };
  const dialect = new PgDialect();
  const database = {
    select(selection) {
      return { from(actualTable) {
        assert.equal(actualTable, table);
        const result = () => {
          if (!state.current) return [];
          if (!selection) return [{ ...state.current }];
          return [Object.fromEntries(Object.entries(selection).map(([key, column]) => [
            key, state.current[column === table[numberKey] ? numberKey : 'id'],
          ]))];
        };
        return { where() {
          return { limit: async () => result(), then: (resolve, reject) => Promise.resolve(result()).then(resolve, reject) };
        } };
      } };
    },
    update(actualTable) {
      assert.equal(actualTable, table);
      return { set(patch) { return { where(predicate) {
        return { returning: async () => {
          beforeUpdate(state);
          const query = dialect.sqlToQuery(predicate);
          state.predicates.push(query);
          const guardsSource = query.sql.includes('not like') && query.params.includes('BASE-%');
          if (!state.current || (guardsSource && state.current[numberKey].startsWith('BASE-'))) return [];
          Object.assign(state.current, patch);
          state.writes++;
          return [{ id: state.current.id }];
        } };
      } }; } };
    },
  };
  return { service: new ArchiveService(database), state };
}

const mutations = [
  { kind: 'provider', method: 'updateProvider', values: { name: '新名称', providerType: 'construction_unit', admissionStatus: 'approved' } },
  { kind: 'provider', method: 'updateProviderStatus', values: { status: 'disabled' } },
  { kind: 'staff', method: 'updateStaff', values: { name: '新名称', phone: '13800000000', staffType: 'internal_engineer' } },
  { kind: 'staff', method: 'updateStaffStatus', values: { status: 'disabled' } },
];

for (const mutation of mutations) {
  test(`${mutation.method} 拒绝正式Base镜像且不写库，普通历史本地记录保留可编辑`, async () => {
    const mirrored = fixture(mutation.kind, 'BASE-recFormal');
    await assert.rejects(mirrored.service[mutation.method]('fixture-id', mutation.values), error =>
      error.getStatus?.() === 403 && error.message.includes('正式'));
    assert.equal(mirrored.state.writes, 0);
    assert.equal(mirrored.state.current.name, '原名称');
    assert.equal(mirrored.state.current.status, 'active');
    const local = fixture(mutation.kind, mutation.kind === 'provider' ? 'PRV-202612-001' : 'STF-202612-001');
    assert.deepEqual(await local.service[mutation.method]('fixture-id', mutation.values), { id: 'fixture-id' });
    assert.equal(local.state.writes, 1);
    assert.equal(local.state.current[mutation.method.endsWith('Status') ? 'status' : 'name'],
      mutation.method.endsWith('Status') ? 'disabled' : '新名称');
  });

  test(`${mutation.method} 记录不存在返回404，检查后变为镜像也不能写入`, async () => {
    const missing = fixture(mutation.kind, null);
    await assert.rejects(missing.service[mutation.method]('fixture-id', mutation.values), error => error.getStatus?.() === 404);
    assert.equal(missing.state.writes, 0);
    const numberKey = mutation.kind === 'provider' ? 'providerNo' : 'staffNo';
    const changed = fixture(mutation.kind, 'LOCAL-001', state => { state.current[numberKey] = 'BASE-recConcurrent'; });
    await assert.rejects(changed.service[mutation.method]('fixture-id', mutation.values), error => error.getStatus?.() === 403);
    assert.equal(changed.state.writes, 0);
    assert.match(changed.state.predicates[0].sql, /not like/);
    assert(changed.state.predicates[0].params.includes('BASE-%'));
  });
}
