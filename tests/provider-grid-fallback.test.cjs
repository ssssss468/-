require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const fs = require('node:fs');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const loaded = new Map();
function load(relative) {
  const file = path.resolve(root, relative);
  if (loaded.has(file)) return loaded.get(file).exports;
  const current = new Module(file, module);
  loaded.set(file, current);
  current.paths = module.paths;
  current.require = name => {
    if (name.startsWith('@shared/')) return load('shared/' + name.slice(8) + '.ts');
    if (name === '@lark-apaas/fullstack-nestjs-core') return { DRIZZLE_DATABASE: 'isolated-db' };
    if (name.startsWith('.')) {
      const target = path.resolve(path.dirname(file), name + '.ts');
      if (/[/\\]shared[/\\]|[/\\]database[/\\]schema\.ts$|[/\\](briefing-files\.config|provider-search|provider-assignment-group|base-value)\.ts$/.test(target))
        return load(target);
      return {};
    }
    return require(name);
  };
  current._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true },
  }).outputText, file);
  return current.exports;
}
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const { ProviderAssignmentService } = load('server/modules/delivery/provider-assignment.service.ts');
const briefingConfig = load('server/modules/delivery/briefing-files.config.ts');
const { BRIEFING_FILES } = briefingConfig;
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
      gridId: 'original-grid',
      deliveryFields: { province: '广东省', city: '佛山市', district: '禅城区', town: '祖庙街道',
        debugStaffId: mode === 'none' ? '' : explicit, projectManagerStaffId: grid,
        debugProjectList: '历史调试交底', debugProjectListUrl: 'https://example.test/existing-debug',
        assistDebugStaffId: grid, subsystemIds: ['base:recExisting'],
        subsystemCounts: [{ subsystemId: 'base:recExisting', carparkCount: 10, channelCount: 2 }] } }],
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
      enqueueConstructionTransfer: async (tx, ticketId, staffId, operator, revision) => {
        tx.data.dly_sys_param.push({ paramKey: 'construction-transfer:' + ticketId + ':' + revision, staffId, operator });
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

test('施工派单只保存施工事项，保留已派调试人与网格关联，不重发调试通知', async () => {
  const state = fixture();
  await state.complete();
  const row = state.data.dly_ticket[0];
  assert.equal(row.deliveryFields.debugStaffId, explicit);
  assert.equal(row.deliveryFields.projectManagerStaffId, grid);
  assert.equal(row.gridId, 'original-grid');
  assert.equal(row.handlerStaffId, worker);
  assert.equal(row.status, 'pending_construction');
  assert.equal(row.deliveryRevision, 2);
  assert.deepEqual(state.addresses, []);
  assert.equal(state.data.dly_sys_param.length, 2);
  assert.deepEqual(state.data.dly_sys_param[1], { paramKey: 'construction-transfer:' + id + ':2', staffId: worker, operator: 'operator' });
  assert.equal(row.deliveryFields.debugProjectList, '历史调试交底');
  assert.equal(row.deliveryFields.debugProjectListUrl, 'https://example.test/existing-debug');
  assert.equal(row.deliveryFields.assistDebugStaffId, grid);
  assert.deepEqual(row.deliveryFields.subsystemIds, ['base:recExisting']);
  assert.deepEqual(row.deliveryFields.subsystemCounts, [{ subsystemId: 'base:recExisting', carparkCount: 10, channelCount: 2 }]);
  assert.equal(row.projectId, 'project');
  assert.doesNotMatch(state.data.dly_ticket_log[0].content, /调试/);
  await state.complete();
  assert.equal(state.data.dly_ticket[0].deliveryRevision, 2);
  assert.equal(state.data.dly_sys_param.length, 2);
});

test('旧请求填写调试人员或交底均拒绝刷新，不写任何施工或调试数据', async () => {
  const selected = fixture({ assigned: explicit });
  await assert.rejects(selected.complete(), /不再填写.*刷新/);
  assert.equal(selected.data.dly_ticket[0].status, 'pending_dispatch');
  for (const extra of [
    { debugProviderId: provider }, { debugStaffId: explicit },
    { debugProjectList: '旧调试资料' }, { debugProjectListUrl: debugFile.url },
  ]) {
    const state = fixture();
    Object.assign(state.input, extra);
    await assert.rejects(state.complete(), /不再填写.*刷新/);
    assert.equal(state.data.dly_ticket[0].deliveryRevision, 1);
    assert.equal(state.data.dly_sys_param.length, 1);
  }
});

test('无需调试的施工单保留原施工流程，不查询网格或发送调试通知', async () => {
  const skipped = fixture({ mode: 'none' });
  await skipped.complete();
  assert.deepEqual(skipped.addresses, []);
  assert.equal(skipped.data.dly_sys_param.length, 2);
  assert.equal(skipped.data.dly_ticket[0].deliveryFields.debugStaffId, '');
});

test('施工派单不再被调试网格或交底来源阻塞，历史兼容枚举均保留调试记录', async () => {
  for (const options of [
    { manager: { gridId: null, staffId: null } },
    { status: 'inactive' },
    { bound: false },
    { mode: 'remote' },
    { mode: 'required' },
  ]) {
    const state = fixture(options);
    state.service.briefingFiles = purpose => {
      assert.equal(purpose, 'construction');
      return briefingConfig.briefingFilesFor(purpose);
    };
    await state.complete();
    assert.equal(state.data.dly_ticket[0].status, 'pending_construction');
    assert.equal(state.data.dly_ticket[0].deliveryRevision, 2);
    assert.equal(state.data.dly_ticket[0].deliveryFields.debugStaffId, explicit);
    assert.equal(JSON.parse(state.data.dly_sys_param[0].paramValue).state, 'complete');
    assert.equal(state.data.dly_sys_param.length, 2);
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

test('移除调试填写不放宽施工必填、本人权限或版本保护', async () => {
  for (const [patch, reason] of [
    [{ constructionProjectList: '' }, /施工交底资料/],
    [{ constructionChecklistUrl: 'invalid' }, /http/],
    [{ revision: 0 }, /工单已更新/],
    [{ constructionProviderId: grid }, /所属服务商|服务商|人员/],
  ]) {
    const state = fixture();
    Object.assign(state.input, patch);
    await assert.rejects(state.complete(), reason);
    assert.equal(state.data.dly_ticket[0].deliveryRevision, 1);
    assert.equal(state.data.dly_ticket_log.length, 0);
  }
  const denied = fixture();
  denied.service.member = async () => false;
  await assert.rejects(denied.complete(), /群成员/);
  assert.equal(denied.data.dly_ticket[0].deliveryRevision, 1);
  const skipped = fixture();
  skipped.data.dly_ticket[0].needConstruction = false;
  await assert.rejects(skipped.complete(), /工单已更新/);
  assert.equal(skipped.data.dly_ticket[0].deliveryRevision, 1);
});
