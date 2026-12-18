require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { PgDialect } = require('drizzle-orm/pg-core');
const { DeliveryDirectoryService } = require('../server/modules/delivery/directory.service.ts');
const { ArchiveService } = require('../server/modules/delivery/legacy/modules/archive/archive.service.ts');
const { staff, serviceGrid } = require('../server/modules/delivery/legacy/database/schema.ts');

function stored(id, status) {
  return {
    id, name: id, status, staffNo: 'BASE-' + id, gridNo: 'BASE-' + id,
    gridId: null, createdAt: new Date('2026-12-16T00:00:00Z'),
  };
}

function fixture(people = [], grids = []) {
  const tables = new Map([[staff, people.map(item => ({ ...item }))], [serviceGrid, grids.map(item => ({ ...item }))]]);
  const predicates = [];
  const updates = [];
  const dialect = new PgDialect();
  const database = {
    insert(table) { return { values(values) { return { async onConflictDoUpdate() {
      const storedRows = tables.get(table);
      assert(storedRows, 'unexpected table inserted');
      for (const input of values) {
        const existing = storedRows.find(item => item.id === input.id);
        if (existing) Object.assign(existing, input);
        else storedRows.push({ ...input, gridId: null, createdAt: new Date('2026-12-16T00:00:00Z') });
      }
    } }; } }; },
    update(table) { return { set(patch) { return { async where(predicate) {
      const query = dialect.sqlToQuery(predicate);
      updates.push({ patch, query });
      const matches = tables.get(table).filter(item => query.sql.includes('"platform_user_id"')
        ? item.platformUserId === query.params[0]
        : item.gridNo.startsWith('BASE-') && !query.params.slice(1).includes(item.id));
      for (const item of matches) Object.assign(item, patch);
    } }; } }; },
    select(selection) { return { from(table) {
      let values = [...(tables.get(table) || [])];
      let limit = values.length;
      const result = () => selection?.value ? [{ value: values.length }]
        : selection?.row ? values.map(row => ({ row, providerName: null, staffName: null, backupStaffName: null }))
          : values;
      const chain = {
        leftJoin() { return chain; },
        where(predicate) {
          if (predicate) {
            const query = dialect.sqlToQuery(predicate);
            predicates.push(query);
            if (query.sql.includes('"status" =')) values = values.filter(item => item.status === query.params[0]);
            else if (query.sql.includes('"status" in')) values = values.filter(item => query.params.includes(item.status));
            else throw Error('unexpected selector ' + query.sql);
          }
          return chain;
        },
        orderBy() { return chain; },
        limit(value) { limit = value; return chain; },
        offset(value) { return Promise.resolve(result().slice(value, value + limit)); },
        then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject); },
      };
      return chain;
    } }; },
  };
  return { database, tables, predicates, updates };
}

test('全量同步及单独人员同步仅在岗启用，休假停用缺状态保持停用并清除登录绑定', async () => {
  const state = fixture();
  const rows = ['在岗', '休假', '停用', ''].map((status, index) => ({
    record_id: 'recStaff' + index,
    fields: { 姓名: '人员' + index, 状态: status, 人员类型: '内部', 妙搭用户ID: 'user-' + index },
  }));
  const base = { search: async key => ({
    items: key === 'staff' ? rows : key === 'grids' ? [
      { record_id: 'recGridActive', fields: { 网格名称: '有效网格', 状态: '有效' } },
      { record_id: 'recGridDisabled', fields: { 网格名称: '停用网格', 状态: '停用' } },
    ] : [],
  }) };
  await new DeliveryDirectoryService(base, state.database).ensure();
  assert.deepEqual(state.tables.get(staff).map(item => [item.status, item.platformUserId]), [
    ['active', 'user-0'], ['disabled', null], ['disabled', null], ['disabled', null],
  ]);
  assert.deepEqual(state.tables.get(serviceGrid).map(item => item.status), ['active', 'disabled']);
  const service = new DeliveryDirectoryService(base, state.database);
  await service.syncStaffRecords([{ ...rows[0], fields: { ...rows[0].fields, 状态: '休假' } }]);
  assert.equal(state.tables.get(staff)[0].status, 'disabled');
  assert.equal(state.tables.get(staff)[0].platformUserId, null);
});

test('网格刷新将停用和正式来源已移除记录写disabled，保留本地网格状态', async () => {
  const removed = stored('removed-base-grid', 'active');
  const local = { ...stored('local-grid', 'active'), gridNo: 'GRID-202612-001' };
  const state = fixture([], [removed, local]);
  const base = { search: async key => ({ items: key === 'grids' ? [
    { record_id: 'recGridActive', fields: { 网格名称: '有效网格', 状态: '有效' } },
    { record_id: 'recGridDisabled', fields: { 网格名称: '停用网格', 状态: '停用' } },
  ] : [] }) };
  await new DeliveryDirectoryService(base, state.database).refreshGridReferences();
  assert.equal(state.tables.get(serviceGrid).find(item => item.id === removed.id).status, 'disabled');
  assert.equal(state.tables.get(serviceGrid).find(item => item.id === local.id).status, 'active');
  assert.equal(state.tables.get(serviceGrid).find(item => item.name === '停用网格').status, 'disabled');
});

test('身份查无人员或正式详情丢失时写disabled并解除绑定，正常在岗身份仍启用', async () => {
  for (const existsInSearch of [false, true]) {
    const state = fixture([{ ...stored('identity-row', 'active'), platformUserId: 'fixture-user' }]);
    const base = {
      search: async () => ({ items: existsInSearch ? [{ record_id: 'recIdentity' }] : [] }),
      batchGet: async () => [],
    };
    await new DeliveryDirectoryService(base, state.database).syncIdentity('fixture-user');
    assert.equal(state.tables.get(staff)[0].status, 'disabled');
    assert.equal(state.tables.get(staff)[0].platformUserId, null);
  }
  const state = fixture();
  const base = {
    search: async () => ({ items: [{ record_id: 'recIdentity' }] }),
    batchGet: async () => [{ record_id: 'recIdentity', fields: { 姓名: '在岗人员', 状态: '在岗', 妙搭用户ID: 'fixture-user' } }],
  };
  await new DeliveryDirectoryService(base, state.database).syncIdentity('fixture-user');
  assert.equal(state.tables.get(staff)[0].status, 'active');
  assert.equal(state.tables.get(staff)[0].platformUserId, 'fixture-user');
});

for (const entry of [
  { table: staff, list: 'listStaffs', options: 'listStaffOptions', label: '人员' },
  { table: serviceGrid, list: 'listGrids', options: 'listGridOptions', label: '网格' },
]) {
  test(`${entry.label}列表兼容旧inactive，停用过滤含新旧值且计数分页一致，候选仅active`, async () => {
    const rows = [stored('old-disabled', 'inactive'), stored('new-disabled', 'disabled'), stored('active', 'active')];
    const state = fixture(entry.table === staff ? rows : [], entry.table === serviceGrid ? rows : []);
    const archive = new ArchiveService(state.database);
    const all = await archive[entry.list]({ page: 1, pageSize: 20 });
    assert.deepEqual(all.items.map(item => item.status), ['disabled', 'disabled', 'active']);
    const before = state.predicates.length;
    const page = await archive[entry.list]({ status: 'disabled', page: 2, pageSize: 1 });
    assert.equal(page.total, 2);
    assert.deepEqual(page.items.map(item => item.id), ['new-disabled']);
    assert.deepEqual(state.predicates[before], state.predicates[before + 1]);
    assert.deepEqual(state.predicates[before].params, ['disabled', 'inactive']);
    assert.equal((await archive[entry.list]({ status: 'inactive' })).total, 2);
    assert.deepEqual((await archive[entry.options]()).map(item => item.id), ['active']);
  });
}
