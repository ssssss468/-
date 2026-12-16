require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  return originalResolve.call(this, name.startsWith('@shared/')
    ? path.resolve(__dirname, '../dist/shared', name.slice(8)) : name, parent, ...rest);
};
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const { ProviderAssignmentService } = require('../dist/server/modules/delivery/provider-assignment.service');
const { BRIEFING_FILES } = require('../dist/server/modules/delivery/briefing-files.config');
const briefingConfig = require('../dist/server/modules/delivery/briefing-files.config');
const debugFile = {
  id: 'fixture-debug.pdf',
  name: 'fixture-debug.pdf',
  url: 'https://example.test/fixture-debug.pdf',
};
const id = '11111111-1111-4111-8111-111111111111';
const worker = '22222222-2222-4222-8222-222222222222';
const grid = '33333333-3333-4333-8333-333333333333';
const explicit = '44444444-4444-4444-8444-444444444444';
const provider = '55555555-5555-4555-8555-555555555555';
const dialect = new PgDialect();
const property = name => name.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

function fixture({ assigned = '', mode = 'onsite', manager = { gridId: 'grid', staffId: grid }, status = 'active', bound = true } = {}) {
  const data = {
    dly_ticket: [{ id, ticketType: 'delivery', needConstruction: true, projectId: 'project',
      currentNode: 'construction', status: 'pending_dispatch', deliveryRevision: 1, dispatchMode: mode,
      deliveryFields: { province: '广东省', city: '佛山市', district: '禅城区', town: '祖庙街道', debugStaffId: explicit } }],
    dly_staff: [
      { id: worker, name: '施工人员', status: 'active' },
      { id: grid, name: '网格员', status, platformUserId: bound ? 'grid-user' : null },
      { id: explicit, name: '指定调试人', status: 'active' },
    ],
    dly_sys_param: [{ id: 'job', paramKey: 'delivery-provider-assignment:' + id, paramValue: '{"state":"pending"}' }],
    dly_ticket_log: [],
  };
  const matches = (row, predicate) => {
    if (!predicate) return true;
    const query = dialect.sqlToQuery(predicate);
    for (const match of query.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g))
      if (row[property(match[1])] !== query.params[Number(match[2]) - 1]) return false;
    for (const match of query.sql.matchAll(/"([a-z_]+)"\s+in\s*\(([^)]+)\)/gi)) {
      const values = [...match[2].matchAll(/\$(\d+)/g)].map(item => query.params[Number(item[1]) - 1]);
      if (!values.includes(row[property(match[1])])) return false;
    }
    return true;
  };
  const db = { data, failLog: false };
  db.select = projection => ({ from: table => {
    let predicate;
    const query = {
      where: condition => (predicate = condition, query), for: () => query,
      then: (resolve, reject) => Promise.resolve(data[getTableName(table)].filter(row => matches(row, predicate))
        .map(row => projection ? Object.fromEntries(Object.entries(projection)
          .map(([key, column]) => [key, row[property(column.name)]])) : structuredClone(row))).then(resolve, reject),
    };
    return query;
  } });
  db.update = table => ({ set: patch => ({ where: predicate => Promise.resolve().then(() => {
    for (const row of data[getTableName(table)].filter(row => matches(row, predicate))) Object.assign(row, structuredClone(patch));
  }) }) });
  db.insert = table => ({ values: async value => {
    if (getTableName(table) === 'dly_ticket_log' && db.failLog) throw Error('log unavailable');
    data[getTableName(table)].push(structuredClone(value));
  } });
  db.transaction = async work => {
    const snapshot = structuredClone(data);
    try { return await work(db); } catch (error) { Object.assign(data, snapshot); throw error; }
  };
  const addresses = [];
  const service = Object.create(ProviderAssignmentService.prototype);
  Object.assign(service, {
    db, job: async () => JSON.parse(data.dly_sys_param[0].paramValue),
    member: async () => true, refreshCard: async () => {},
    briefingFiles: purpose => purpose === 'debugging'
      ? [debugFile]
      : briefingConfig.briefingFilesFor(purpose),
    eligibleExternalStaff: async providerId => (providerId && providerId !== provider)
      ? []
      : [{ id: worker, name: '施工人员', providerId: provider }, { id: explicit, name: '指定调试人', providerId: provider }],
    materializeExternalStaff: async person => ({ id: person.id, status: 'active', platformUserId: null }),
    base: { search: async () => { throw Error('unexpected Base read'); } },
    fields: { resolveManager: async (...address) => { addresses.push(address); return manager; } },
    debugNotifications: {
      enqueue: async (tx, ticketId, staffId) => {
        tx.data.dly_sys_param.push({ paramKey: 'notification:' + ticketId, staffId });
      },
      deliver: async () => {},
    },
  });
  const input = {
    revision: 1, constructionProviderId: provider, constructionStaffId: worker,
    debugProviderId: assigned ? provider : '', debugStaffId: assigned,
    constructionChecklistUrl: 'https://example.test/budget',
    constructionProjectList: BRIEFING_FILES[0].name,
    debugProjectList: assigned ? debugFile.name : '',
  };
  return { data, db, service, addresses, input, complete: () => service.complete(id, input, 'operator') };
}

test('施工派单未选调试人时按四级地址兜底，保留施工办理人，事务内保存并排通知', async () => {
  const state = fixture();
  await state.complete();
  const row = state.data.dly_ticket[0];
  assert.equal(row.deliveryFields.debugStaffId, grid);
  assert.equal(row.deliveryFields.projectManagerStaffId, grid);
  assert.equal(row.gridId, 'grid');
  assert.equal(row.handlerStaffId, worker);
  assert.equal(row.status, 'pending_construction');
  assert.equal(row.deliveryRevision, 2);
  assert.deepEqual(state.addresses, [['广东省', '佛山市', '禅城区', '祖庙街道']]);
  assert.equal(state.data.dly_sys_param[1].staffId, grid);
  assert.match(state.data.dly_ticket_log[0].content, /由服务网格兜底：网格员/);
  await state.complete();
  assert.equal(state.data.dly_ticket[0].deliveryRevision, 2);
  assert.equal(state.data.dly_sys_param.length, 2);
});

test('明确选人优先，不查询网格；无需调试不产生兜底或通知', async () => {
  const selected = fixture({ assigned: explicit });
  await selected.complete();
  assert.equal(selected.data.dly_ticket[0].deliveryFields.debugStaffId, explicit);
  assert.deepEqual(selected.addresses, []);
  assert.equal(selected.data.dly_sys_param[1].staffId, explicit);
  const skipped = fixture({ mode: 'none' });
  await skipped.complete();
  assert.deepEqual(skipped.addresses, []);
  assert.equal(skipped.data.dly_sys_param.length, 1);
  assert.equal(skipped.data.dly_ticket[0].deliveryFields.debugStaffId, '');
});

test('网格缺失、停用或无绑定拒绝且不部分完成派单', async () => {
  for (const [options, reason] of [
    [{ manager: { gridId: null, staffId: null } }, /未匹配/],
    [{ status: 'inactive' }, /未启用/],
    [{ bound: false }, /未绑定/],
  ]) {
    const state = fixture(options);
    await assert.rejects(state.complete(), reason);
    assert.equal(state.data.dly_ticket[0].status, 'pending_dispatch');
    assert.equal(state.data.dly_ticket[0].deliveryRevision, 1);
    assert.equal(JSON.parse(state.data.dly_sys_param[0].paramValue).state, 'pending');
    assert.equal(state.data.dly_sys_param.length, 1);
  }
});

test('日志失败整笔回滚，原待办重试后仅完成一次', async () => {
  const state = fixture();
  state.db.failLog = true;
  await assert.rejects(state.complete(), /log unavailable/);
  assert.equal(state.data.dly_ticket[0].status, 'pending_dispatch');
  assert.equal(state.data.dly_sys_param.length, 1);
  state.db.failLog = false;
  await state.complete();
  assert.equal(state.data.dly_ticket[0].status, 'pending_construction');
  assert.equal(state.data.dly_sys_param.length, 2);
});
