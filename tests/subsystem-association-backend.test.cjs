require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const root = '../dist/server/modules/delivery/legacy/modules/ticket/';
const { DeliveryFieldsService } = require(root + 'delivery-fields.service.js');
const { DeliverySubsystemReader } = require(root + 'delivery-subsystem-reader.service.js');
const { SubsystemAssociationService } = require(root + 'subsystem-association.service.js');
const { DeliveryFieldsController } = require(root + 'delivery-fields.controller.js');
const { DebugTaskNotificationService } = require('../dist/server/modules/delivery/debug-task-notification.service.js');
const { DebuggingExecutionService } = require(root + 'debugging-execution.service.js');
const { SubsystemCatalogService } = require('../dist/server/modules/service-center/subsystem-catalog.service.js');
const schema = require('../dist/server/modules/delivery/legacy/database/schema.js');
const { deliveryFieldValuesSchema } = require('../dist/shared/delivery-source/delivery-fields.js');
const { debuggingPhotoErrors } = require('../dist/shared/delivery-source/task-submit-validation.js');
const ID = '00000000-0000-4000-8000-000000000001', PROJECT = '00000000-0000-4000-8000-000000000002';
const OWNER = '00000000-0000-4000-8000-000000000003', ASSIST = '00000000-0000-4000-8000-000000000004';
const OLD = '00000000-0000-4000-8000-000000000005';
const copy = value => structuredClone(value);

// An isolated relational substitute evaluates actual Drizzle WHERE expressions and rolls
// back its entire state if any operation in the real service transaction fails.
function database(initial) {
  const state = copy(initial), dialect = new PgDialect();
  const name = table => getTableName(table);
  const columnKey = (table, column) => Object.keys(table).find(key => table[key]?.name === column);
  function matches(table, row, where) {
    if (!where) return true;
    const query = dialect.sqlToQuery(where), sql = query.sql;
    if (table === schema.serviceSubsystem)
      assert.ok(query.params.every(value => typeof value !== 'string' || !value.startsWith('base:')), 'Base references must never reach a SQL UUID predicate');
    const equalities = [...sql.matchAll(/"[^"]+"\."([^"]+)"\s*=\s*\$(\d+)/g)];
    for (const [, column, index] of equalities)
      if (row[columnKey(table, column)] !== query.params[Number(index) - 1]) return false;
    for (const [, column, index] of sql.matchAll(/COALESCE\("[^"]+"\."([^"]+)",\s*0\)\s*=\s*\$(\d+)/gi))
      if ((row[columnKey(table, column)] ?? 0) !== query.params[Number(index) - 1]) return false;
    for (const [, column, args] of sql.matchAll(/"[^"]+"\."([^"]+)" in \(([^)]+)\)/g)) {
      const values = [...args.matchAll(/\$(\d+)/g)].map(m => query.params[Number(m[1]) - 1]);
      if (!values.includes(row[columnKey(table, column)])) return false;
    }
    return true;
  }
  function select(projection) {
    let table, where, limit;
    const chain = {
      from(value) { table = value; return this; },
      where(value) { where = value; return this; },
      leftJoin() { return this; }, orderBy() { return this; },
      limit(value) { limit = value; return this; },
      for() { return this; },
      then(resolve, reject) {
        try {
          let rows = (state[name(table)] ?? []).filter(row => matches(table, row, where));
          if (limit) rows = rows.slice(0, limit);
          resolve(copy(projection ? rows.map(row => Object.fromEntries(Object.entries(projection).map(([key, col]) => [key, row[columnKey(table, col.name)]]))) : rows));
        } catch (error) { reject(error); }
      },
    };
    return chain;
  }
  const db = {
    state, select, failLog: false, beforeTransaction: null, conflict: false,
    update(table) {
      let patch, where;
      return {
        set(value) { patch = value; return this; }, where(value) { where = value; return this; },
        async returning() {
          if (db.conflict) return [];
          const changed = (state[name(table)] ?? []).filter(row => matches(table, row, where));
          changed.forEach(row => Object.assign(row, copy(patch)));
          return changed.map(row => ({ id: row.id }));
        },
      };
    },
    insert(table) {
      let pending;
      const insert = value => {
        if (table === schema.ticketLog && db.failLog) throw new Error('isolated audit failure');
        (state[name(table)] ??= []).push(copy(value));
      };
      return {
        values: value => {
          pending = value;
          return {
            onConflictDoNothing: async() => insert(value),
            then: async(resolve, reject) => { try { insert(value); resolve(); } catch (error) { reject(error); } },
          };
        },
      };
    },
    async transaction(run) {
      if (db.beforeTransaction) { const hook = db.beforeTransaction; db.beforeTransaction = null; hook(); }
      const before = copy(state);
      try { return await run(db); }
      catch (error) {
        Object.keys(state).forEach(key => delete state[key]); Object.assign(state, before);
        throw error;
      }
    },
  };
  return db;
}
function fixture({ notifications = false } = {}) {
  const row = {
    id: ID, ticketType: 'delivery', projectId: PROJECT, contractId: null, currentNode: 'debugging',
    status: 'pending_subsystem', dispatchMode: 'onsite', needConstruction: false,
    deliveryRevision: 0, updatedAt: new Date('2026-12-15T00:00:00Z'), deliveryFields: deliveryFieldValuesSchema.parse({ debugStaffId: OWNER, assistDebugStaffId: ASSIST }),
  };
  const project = { id: PROJECT, name: '正式项目', source: 'target_base:recP', projectNo: 'BASE-recP', address: '项目地址' };
  const db = database({
    [getTableName(schema.ticket)]: [row], [getTableName(schema.serviceProject)]: [project],
    [getTableName(schema.staff)]: [
      { id: OWNER, name: '主调试人', platformUserId: 'owner', status: 'active' },
      { id: ASSIST, name: '协助人', platformUserId: 'assist', status: 'active' },
    ],
    [getTableName(schema.ticketExecRecord)]: [], [getTableName(schema.ticketLog)]: [],
    [getTableName(schema.serviceSubsystem)]: [{
      id: OLD, projectId: PROJECT, name: '历史系统', contractId: null, productType: '停车收费系统', systemSoftware: 'ACMS', createdAt: new Date(),
      parkcode: null, authorizationTime: null, carparkCount: 2, channelCount: 4,
    }],
  });
  const records = [{ record_id: 'recS', fields: { '业务系统名称': '正式子系统', '车位数': 100, '通道数': 2, '软件类型': 'ACMS', '所属项目': ['recP'], '解决方案标签': ['出入口'], '演示数据': false } }];
  const calls = [];
  const messages = [];
  const bot = { associationCard: async(...args) => { messages.push(args); return { message_id: 'om-subsystem' }; } };
  const auth = { getBatchLarkUserIds: async ids => ids.map(id => 'lark-' + id) };
  const debugNotifications = notifications
    ? new DebugTaskNotificationService(db, bot, auth) : undefined;
  const base = {
    unavailable: false,
    async batchGet(table, ids) {
      calls.push(['batchGet', table, ids]);
      if (this.unavailable) throw new Error('Base offline');
      return table === 'subsystems' ? copy(records.filter(row => ids.includes(row.record_id))) : [{ record_id: 'recP', fields: { '项目名称': '正式项目' } }];
    },
    async search(...args) { calls.push(['search', ...args]); if (this.unavailable) throw new Error('Base offline'); return { items: copy(records), has_more: true, page_token: 'next' }; },
  };
  const support = {
    async nextExecRecordNo() { return 'ISOLATED-EXEC'; },
    async getTicketOrThrow(id) { const row = db.state[getTableName(schema.ticket)].find(row => row.id === id); if (!row) throw new Error('not found'); return copy(row); },
    async writeLog(id, action, content, operator) { await db.insert(schema.ticketLog).values({ ticketId: id, action, content, operator }); },
  };
  const reader = new DeliverySubsystemReader(db, base, new SubsystemCatalogService(base));
  const fields = new DeliveryFieldsService(db, support, undefined, undefined, undefined, reader);
  const readiness = notifications ? { preparationStatus: async() => 'pending_debugging' } : undefined;
  const service = new SubsystemAssociationService(db, fields, reader, undefined, readiness, debugNotifications);
  const controller = new DeliveryFieldsController(fields, {}, {}, service);
  return {
    db, base, reader, fields, service, controller, records, calls, messages, support,
    row: () => db.state[getTableName(schema.ticket)][0], project: () => db.state[getTableName(schema.serviceProject)][0],
    people: () => db.state[getTableName(schema.staff)], logs: () => db.state[getTableName(schema.ticketLog)],
    exec: () => db.state[getTableName(schema.ticketExecRecord)],
    save: (user = 'owner', manager = false, ids = ['base:recS'], revision = 0) => service.save(ID, { revision, subsystemIds: ids }, user, manager),
  };
}
test('authenticated controller GET uses canonical catalog filters, search and cursor; PUT roundtrip advances once and logs readable audit', async () => {
  const f = fixture(), req = { userContext: { userId: 'owner', roles: [] } };
  const doc = await f.controller.association(ID, req, { search: 'ACMS', cursor: 'current', pageSize: '12' });
  assert.equal(doc.canEdit, true); assert.equal(doc.items[0].id, 'base:recS'); assert.equal(doc.nextCursor, 'next');
  const query = f.calls.find(call => call[0] === 'search' && call[1] === 'subsystems');
  assert.equal(query[4], 'current'); assert.equal(query[5], 12);
  assert.ok(query[3].conditions.some(c => c.field_name === '所属项目' && c.value[0] === 'recP'));
  assert.ok(query[3].children[0].conditions.some(c => c.value[0] === 'ACMS'));
  const result = await f.controller.saveAssociation(ID, { revision: 0, subsystemIds: ['base:recS'] }, req);
  assert.equal(result.revision, 1); assert.equal(result.selected[0].name, '正式子系统');
  assert.equal(f.row().status, 'pending_debugging');
  assert.equal((await f.fields.get(ID)).subsystems[0].id, 'base:recS');
  const log = JSON.parse(f.logs()[0].content); assert.match(log.summary, /正式子系统/); assert.deepEqual(log.after, ['base:recS']);
  const retry = await f.save('owner', false, ['base:recS'], 1);
  assert.equal(retry.revision, 1); assert.equal(f.logs().length, 1);
});
test('grid task owner can prepare formal subsystems before construction dispatch without advancing construction or replacing its worker', async () => {
  const f = fixture();
  f.row().needConstruction = true; f.row().currentNode = 'construction'; f.row().status = 'pending_dispatch';
  f.row().handlerStaffId = 'construction-worker'; f.row().deliveryFields.debugStaffId = ASSIST;
  f.db.state[getTableName(schema.sysParam)] = [{
    paramKey: 'delivery-project-association:' + ID,
    paramValue: JSON.stringify({ mode: 'grid-preparation', gridStaffId: OWNER, state: 'complete' }),
  }];
  f.fields.resolveManager = async () => ({ staffId: OWNER, gridId: 'grid' });
  const doc = await f.service.get(ID, 'owner', false);
  assert.equal(doc.canEdit, true); assert.equal(doc.items[0].id, 'base:recS');
  const saved = await f.save();
  assert.equal(saved.selected[0].id, 'base:recS');
  assert.equal(f.row().status, 'pending_dispatch'); assert.equal(f.row().currentNode, 'construction');
  assert.equal(f.row().handlerStaffId, 'construction-worker');
  assert.equal(f.row().deliveryFields.debugStaffId, ASSIST);
  assert.deepEqual(f.row().deliveryFields.subsystemIds, ['base:recS']);
});
test('project manager can prepare subsystems even when debug provider is internal', async () => {
  const f = fixture();
  f.row().deliveryFields.projectManagerStaffId = ASSIST;
  f.row().deliveryFields.debugStaffId = OWNER;
  const doc = await f.service.get(ID, 'assist', false);
  assert.equal(doc.canEdit, true);
  const saved = await f.save('assist');
  assert.equal(saved.selected[0].id, 'base:recS');
});
test('subsystem completion enqueues a personal execution notification only after preparation is ready', async () => {
  const f = fixture({ notifications: true });
  f.row().deliveryFields.operatorInfo = '运营方/管理方';
  await f.save();
  assert.equal(f.row().status, 'pending_debugging');
  const job = f.db.state[getTableName(schema.sysParam)]?.find(item =>
    item.paramKey.includes(':execution:') && item.paramKey.endsWith(':' + OWNER));
  assert.ok(job);
  assert.equal(JSON.parse(job.paramValue).state, 'sent');
  assert.equal(f.messages.length, 1);
  assert.equal(f.messages[0][0], 'lark-owner');
  assert.match(f.messages[0][1].header.title.content, /新的调试任务/);
});
test('early grid preparation follows locked task assignee after grid manager changes and still rejects unrelated or terminal tickets', async () => {
  const f = fixture();
  f.row().needConstruction = true; f.row().currentNode = 'construction'; f.row().status = 'in_progress';
  f.row().deliveryFields.debugStaffId = ASSIST;
  f.db.state[getTableName(schema.sysParam)] = [{
    paramKey: 'delivery-project-association:' + ID,
    paramValue: JSON.stringify({ mode: 'grid-preparation', gridStaffId: OWNER, state: 'complete' }),
  }];
  f.fields.resolveManager = async () => ({ staffId: OWNER, gridId: 'grid' });
  await assert.rejects(f.save('stranger'), /仅管理/);
  assert.equal((await f.service.get(ID, 'assist', false)).canEdit, true);
  f.fields.resolveManager = async () => ({ staffId: ASSIST, gridId: 'other-grid' });
  const saved = await f.save();
  assert.equal(saved.selected[0].id, 'base:recS');
  f.row().status = 'cancelled';
  await assert.rejects(f.save('owner', false, ['base:recS'], 1), /准备期/);
});
test('施工阶段调试准备不再依赖网格准备任务：施工节点允许状态内可调整，验收/结束状态锁定', async () => {
  for (const job of [
    null, { state: 'complete', gridStaffId: OWNER },
    { mode: 'grid-preparation', state: 'voided', gridStaffId: OWNER },
    { mode: 'grid-preparation', state: 'unknown', gridStaffId: OWNER },
    { mode: 'grid-preparation', gridStaffId: OWNER }, 'malformed',
  ]) {
    const f = fixture();
    f.row().needConstruction = true; f.row().currentNode = 'construction'; f.row().status = 'in_progress';
    f.db.state[getTableName(schema.sysParam)] = job ? [{
      paramKey: 'delivery-project-association:' + ID, paramValue: job === 'malformed' ? '{' : JSON.stringify(job),
    }] : [];
    f.fields.resolveManager = async () => ({ staffId: OWNER, gridId: 'grid' });
    assert.equal((await f.service.get(ID, 'owner', true)).canEdit, true);
    assert.equal((await f.save('owner', true)).revision, 1);
  }
  const locked = fixture();
  locked.row().needConstruction = true; locked.row().currentNode = 'acceptance'; locked.row().status = 'pending_acceptance';
  assert.equal((await locked.service.get(ID, 'owner', true)).canEdit, false);
  await assert.rejects(locked.save('owner', true), /准备期/);
});
test('permission projection agrees with association GET across early construction, approval waiting, actual work and terminal states', async () => {
  const f = fixture();
  f.row().needConstruction = true;
  f.db.state[getTableName(schema.sysParam)] = [{
    paramKey: 'delivery-project-association:' + ID,
    paramValue: JSON.stringify({ mode: 'grid-preparation', gridStaffId: OWNER, state: 'complete' }),
  }];
  f.fields.resolveManager = async () => ({ staffId: OWNER, gridId: 'grid' });
  for (const [node, status, expected] of [
    ['construction', 'pending_dispatch', true], ['construction', 'in_progress', true],
    ['debugging', 'pending_debug_approval', true], ['debugging', 'in_progress', false],
    ['debugging', 'completed', false], ['construction', 'cancelled', false],
  ]) {
    f.row().currentNode = node; f.row().status = status;
    const permission = await f.service.preparationPermission(ID, 'owner', false);
    assert.equal(permission.canEdit, expected);
    assert.equal((await f.service.get(ID, 'owner', false)).canEdit, permission.canEdit);
  }
  f.row().currentNode = 'construction'; f.row().status = 'in_progress';
  f.exec().push({ ticketId: ID, deliveryNode: 'debugging', recordType: 'checkin', executionPayload: {} });
  assert.equal((await f.service.preparationPermission(ID, 'owner', false)).canEdit, true);
});
test('preparation snapshots allow later association and preserve drafts; recorded debug draft no longer locks association', async () => {
  const { debuggingState } = require('../dist/shared/delivery-source/debugging-execution.js');
  const f = fixture();
  const state = debuggingState.parse({ draft: { values: { equipmentConsistent: '一致' }, files: {} } });
  f.exec().push({ ticketId: ID, deliveryNode: 'debugging', recordType: 'procedure', executionPayload: { debugging: state, preparation: true } });
  assert.equal((await f.service.get(ID, 'owner', false)).canEdit, true);
  await f.save();
  assert.deepEqual(f.exec()[0].executionPayload.debugging.draft, state.draft);
  const old = fixture();
  old.exec().push({ ticketId: ID, deliveryNode: 'debugging', recordType: 'procedure', executionPayload: { debugging: state } });
  assert.equal((await old.service.get(ID, 'owner', false)).canEdit, true);
});
test('merged grid construction preparation snapshot preserves draft, files and history through association; a real visit no longer locks association', async () => {
  const { debuggingState } = require('../dist/shared/delivery-source/debugging-execution.js');
  const f = fixture();
  f.row().needConstruction = true; f.row().currentNode = 'construction'; f.row().status = 'in_progress';
  f.row().handlerStaffId = 'construction-worker'; f.row().deliveryFields.debugStaffId = ASSIST;
  f.db.state[getTableName(schema.sysParam)] = [{
    paramKey: 'delivery-project-association:' + ID,
    paramValue: JSON.stringify({ mode: 'grid-preparation', gridStaffId: OWNER, state: 'complete' }),
  }];
  f.fields.resolveManager = async () => ({ staffId: OWNER, gridId: 'grid' });
  const preparation = debuggingState.parse({
    draft: {
      values: { equipmentConsistent: '一致', trainingStart: '2026-12-16T14:00' },
      files: { debugInspection: [{ name: '准备清单.pdf', url: 'https://example.com/preparation.pdf', filePath: 'debugging/preparation.pdf' }] },
    },
  });
  f.exec().push({
    ticketId: ID, deliveryNode: 'debugging', recordType: 'procedure',
    executionPayload: { debugging: preparation, preparation: true, save: { summary: '待施工完成前的准备资料' } },
  });
  const originalRecords = copy(f.exec());
  assert.equal((await f.service.preparationPermission(ID, 'owner', false)).canEdit, true);
  assert.equal((await f.service.get(ID, 'owner', false)).canEdit, true);
  const saved = await f.save();
  assert.equal(saved.revision, 1); assert.equal(saved.selected[0].id, 'base:recS');
  assert.deepEqual(f.exec(), originalRecords);
  assert.equal(f.row().currentNode, 'construction'); assert.equal(f.row().status, 'in_progress');
  assert.equal(f.row().handlerStaffId, 'construction-worker'); assert.equal(f.row().deliveryFields.debugStaffId, ASSIST);
  const actual = debuggingState.parse({
    ...preparation,
    visits: [{
      id: 'real-visit', at: '2026-12-16T14:05:00Z', longitude: 113.1, latitude: 23.1,
      address: '实际到访', staffId: ASSIST, userId: 'assist', outAt: null, outFile: null,
    }],
  });
  f.exec()[0].executionPayload.debugging = actual;
  assert.equal((await f.service.preparationPermission(ID, 'owner', false)).canEdit, true);
  assert.equal((await f.service.get(ID, 'owner', false)).canEdit, true);
  const adjusted = await f.save('owner', false, ['base:recS'], 1);
  assert.equal(adjusted.revision, 1);
  assert.equal(f.row().currentNode, 'construction'); assert.equal(f.row().status, 'in_progress');
});
test('owner, assistant, unrelated and managers are authorized on server; transfer and disabled identity revoke writes', async () => {
  const f = fixture();
  const assistant = await f.service.get(ID, 'assist', false);
  assert.equal(assistant.canEdit, false); assert.deepEqual(assistant.items, []);
  await assert.rejects(f.save('assist'), /只可查看/);
  await assert.rejects(f.save('stranger'), /仅管理/);
  f.row().deliveryFields.debugStaffId = ASSIST;
  await assert.rejects(f.save('owner'), /仅管理/);
  f.people()[1].status = 'disabled'; await assert.rejects(f.save('assist'), /仅管理/);
  assert.equal((await f.save('manager', true)).revision, 1);
});
test('cross-project, multi-project, demo, unknown software system, deleted formal and forged references cannot be newly associated', async () => {
  for (const patch of [
    { '所属项目': ['recOther'] }, { '所属项目': ['recP', 'recOther'] }, { '演示数据': true },
    { '软件类型': '' }, { '软件系统': '未知系统' }, { '软件系统': '车位引导系统' },
  ]) {
    const f = fixture(); Object.assign(f.records[0].fields, patch); await assert.rejects(f.save()); assert.equal(f.row().deliveryRevision, 0);
  }
  const f = fixture(); f.records.length = 0; await assert.rejects(f.save(), /不存在/);
  await assert.rejects(f.save('owner', false, ['recS']), /Invalid|格式|UUID/);
  await assert.rejects(f.save('owner', false, [OLD]), /旧SQL/);
  await assert.rejects(f.save('owner', false, ['base:recS', 'base:recS']), /重复/);
  await assert.rejects(f.save('owner', false, []), /至少/);
});
test('solution tags do not control current templates when software type gives a definite software system',async()=>{
  for(const tags of [[],['出入口','城市停车'],['其他']]){
    const f=fixture();f.records[0].fields['解决方案标签']=tags;
    const result=await f.save();
    assert.equal(result.selected[0].softwareSystem,'停车收费系统');
    assert.deepEqual(result.selected[0].photoCategories,['0']);
  }
});
test('debug execution snapshots no longer lock association; construction, terminal and disallowed statuses still lock', async () => {
  for (const apply of [
    f => f.row().currentNode = 'construction', f => f.row().status = 'completed', f => f.row().status = 'in_progress',
  ]) { const f = fixture(); apply(f); await assert.rejects(f.save(), /准备期|结束|执行|开始|只可查看/); assert.equal(f.logs().length, 0); }
  for (const apply of [
    f => f.exec().push({ ticketId: ID, deliveryNode: 'debugging', executionPayload: { debugging: { receiptAt: '2026-12-15' } } }),
    f => f.exec().push({ ticketId: ID, deliveryNode: 'debugging', executionPayload: { debugging: { draft: { values: { trainingStart: 'now' }, files: {} } } } }),
    f => f.exec().push({ ticketId: ID, deliveryNode: 'debugging', executionPayload: { debugging: { done: ['devices'] } } }),
    f => f.exec().push({ ticketId: ID, deliveryNode: 'debugging', recordType: 'checkin' }),
  ]) { const f = fixture(); apply(f); assert.equal((await f.save()).revision, 1); }
  const f = fixture(); f.exec().push({ ticketId: ID, deliveryNode: 'debugging', executionPayload: { debugging: { appointmentAt: '2026-12-16', departedAt: '2026-12-15' } } });
  assert.equal((await f.save()).revision, 1);
});
test('stale revision, phase race, owner transfer race, Base mapping race and conditional update conflict never overwrite', async () => {
  const stale = fixture(); await assert.rejects(stale.save('owner', false, ['base:recS'], 9), /更新/);
  for (const [mutate, status] of [
    [f => f.row().status = 'completed', 409],
    [f => f.row().deliveryFields.debugStaffId = ASSIST, 403],
    [f => f.project().source = 'target_base:recOther', 409],
    [f => f.db.conflict = true, 409],
  ]) {
    const f = fixture(); f.db.beforeTransaction = () => mutate(f);
    await assert.rejects(f.save(), error => error.getStatus() === status);
    assert.deepEqual(f.row().deliveryFields.subsystemIds, []); assert.equal(f.logs().length, 0);
  }
});
test('audit failure rolls back association, status and revision; commit response performs no external read', async () => {
  const f = fixture(); f.db.failLog = true;
  await assert.rejects(f.save(), /audit failure/);
  assert.deepEqual(f.row().deliveryFields.subsystemIds, []); assert.equal(f.row().status, 'pending_subsystem'); assert.equal(f.row().deliveryRevision, 0);
  f.db.failLog = false;
  f.db.beforeTransaction = () => { f.base.unavailable = true; };
  const saved = await f.save(); assert.equal(saved.revision, 1); assert.equal(saved.selected[0].name, '正式子系统');
});
test('history preserves UUIDs and drafts, never sends base IDs to UUID lookup; missing/moved/demo formal references stay visible and block completion', async () => {
  const f = fixture(); f.row().deliveryFields.subsystemIds = [OLD, 'base:recS'];
  const selected = await f.fields.get(ID);
  assert.deepEqual(selected.subsystems.map(s => s.id), [OLD, 'base:recS']); assert.equal(selected.subsystems[0].name, '历史系统');
  f.records.length = 0;
  const missing = await f.fields.get(ID); assert.equal(missing.subsystems.length, 2); assert.match(missing.subsystems[1].missingFields[0], /不存在/);
  assert.ok(debuggingPhotoErrors({ values: {}, files: {} }, missing.subsystems).some(error => /不存在/.test(error)));
  const moved = fixture(); moved.row().deliveryFields.subsystemIds = ['base:recS']; moved.records[0].fields['所属项目'] = ['recOther'];
  assert.ok((await moved.fields.get(ID)).subsystems[0].missingFields.some(error => /归属/.test(error)));
  moved.records[0].fields['演示数据'] = true;
  assert.ok((await moved.fields.get(ID)).subsystems[0].missingFields.some(error => /演示/.test(error)));
  f.row().deliveryFields.subsystemIds = [OLD]; f.project().source = 'target_base:recOther';
  assert.equal((await f.fields.get(ID)).subsystems[0].id, OLD);
});
test('ordinary save blocks association/count and operator overwrites but permits unrelated edits; SQL creation is closed', async () => {
  const f = fixture(); f.row().deliveryFields.subsystemIds = [OLD]; f.db.state[getTableName(schema.serviceSubsystem)] = [];
  f.row().deliveryFields.operatorInfo = '调试服务商填写';
  const current = await f.fields.get(ID);
  await assert.rejects(f.fields.save(ID, { revision: 0, values: { ...current.values, operatorInfo: '隔离测试管理方', subsystemIds: ['base:recS'] } }, 'owner'), /专用/);
  await assert.rejects(f.fields.save(ID, { revision: 0, values: { ...current.values, operatorInfo: '隔离测试管理方', subsystemCounts: [{ subsystemId: OLD, carparkCount: 1, channelCount: 1 }] } }, 'owner'), /数量/);
  await assert.rejects(f.fields.save(ID, { revision: 0, values: { ...current.values, parkingContact: '无权更新', operatorInfo: '试图覆盖' } }, 'owner', []), /没有可编辑/);
  const saved = await f.fields.save(ID, { revision: 0, values: { ...current.values, parkingContact: '普通联系人资料更新', operatorInfo: '管理员更新运营方' } }, 'owner');
  assert.equal(saved.values.operatorInfo, '管理员更新运营方'); assert.equal(saved.values.parkingContact, '普通联系人资料更新'); assert.deepEqual(saved.values.subsystemIds, [OLD]);
  assert.equal(saved.subsystems[0].id, OLD);
  await assert.rejects(f.fields.createSubsystem(ID, {}, 'owner'), /新建尚未开放/);
});
test('legacy remote preparation permits drafts before association and checkin', async () => {
  const f = fixture(); f.row().dispatchMode = 'remote';
  const execution = new DebuggingExecutionService(f.db, f.support, f.fields);
  await execution.command(ID, { action: 'appointment', revision: 0, appointmentAt: '2026-12-16T10:00:00Z' }, 'owner');
  assert.equal(f.row().deliveryRevision, 1);
  await f.save('owner', false, ['base:recS'], 1);
  assert.equal(f.row().deliveryRevision, 2);
  await execution.command(ID, { action: 'save', revision: 2, draft: { values: { trainingStart: '2026-12-15' }, files: {} } }, 'owner');
  assert.equal(f.row().deliveryRevision, 3);
  assert.equal((await execution.get(ID, 'owner')).fields.debugMode, 'onsite');
});
test('historical debugging handler is owner only when debugStaffId is empty, explicit reassignment wins; construction handler stays read-only', async () => {
  const f = fixture(); f.row().deliveryFields.debugStaffId = ''; f.row().handlerStaffId = OWNER;
  assert.equal((await f.service.get(ID, 'owner', false)).canEdit, true);
  assert.equal((await f.save()).revision, 1);
  f.row().deliveryFields.debugStaffId = ASSIST;
  await assert.rejects(f.service.get(ID, 'owner', false), error => error.getStatus() === 403);
  f.row().deliveryFields.debugStaffId = ''; f.row().currentNode = 'construction';
  await assert.rejects(f.service.get(ID, 'owner', false), error => error.getStatus() === 403);
});
test('unauthorized reads do not reach Base; archive outage leaves selected references visible, readonly avoids candidate requests', async () => {
  const f = fixture();
  await assert.rejects(f.service.get(ID, 'stranger', false), error => error.getStatus() === 403);
  assert.equal(f.calls.length, 0);
  f.row().deliveryFields.subsystemIds = ['base:recS']; f.base.unavailable = true;
  const doc = await f.service.get(ID, 'assist', false);
  assert.equal(doc.selected[0].id, 'base:recS'); assert.match(doc.selected[0].missingFields[0], /读取失败/);
  assert.ok(f.calls.every(call => call[0] !== 'search'));
});
test('review fixture requires explicit official selection and preserves existing association as an idempotent view', async () => {
  const { ReviewScenesService } = require(root + 'review-scenes.service.js');
  const f = fixture(), review = Object.create(ReviewScenesService.prototype);
  review.records = async () => [{ sceneId: 'scene', ticketId: ID }];
  review.prepare = async () => {};
  review.support = f.support; review.fields = f.fields; review.detail = async () => ({ ok: true });
  await assert.rejects(review.pcFixture('scene', 'subsystem', 'manager'), error => error.getStatus() === 400 && /关联区/.test(error.message));
  assert.equal(f.db.state[getTableName(schema.serviceSubsystem)].length, 1);
  f.row().deliveryFields.subsystemIds = [OLD];
  assert.deepEqual(await review.pcFixture('scene', 'subsystem', 'manager'), { ok: true });
  assert.equal(f.logs().length, 0);
});
test('Nest injects canonical reader into fields and association services; real TicketModule explicitly imports its exported Base dependencies', async () => {
  const { Module } = require('@nestjs/common'), { NestFactory } = require('@nestjs/core');
  const { DRIZZLE_DATABASE } = require('@lark-apaas/fullstack-nestjs-core');
  const { BaseRepository } = require('../dist/server/modules/service-center/base.repository.js');
  const { ServiceCenterModule } = require('../dist/server/modules/service-center/service-center.module.js');
  const { TicketModule } = require(root + 'ticket.module.js');
  const { TicketSupportService } = require(root + 'ticket-support.service.js');
  assert.ok(Reflect.getMetadata('imports', TicketModule).includes(ServiceCenterModule));
  assert.ok(Reflect.getMetadata('exports', ServiceCenterModule).includes(BaseRepository));
  assert.ok(Reflect.getMetadata('exports', ServiceCenterModule).includes(SubsystemCatalogService));
  for (const service of [DeliverySubsystemReader, SubsystemAssociationService, DeliveryFieldsService])
    assert.ok(Reflect.getMetadata('providers', TicketModule).includes(service));
  const f = fixture();
  class IsolatedBaseModule {}
  Module({
    providers: [
      { provide: DRIZZLE_DATABASE, useValue: f.db }, { provide: BaseRepository, useValue: f.base },
      { provide: SubsystemCatalogService, useValue: new SubsystemCatalogService(f.base) },
    ],
    exports: [DRIZZLE_DATABASE, BaseRepository, SubsystemCatalogService],
  })(IsolatedBaseModule);
  class FeatureModule {}
  Module({
    imports: [IsolatedBaseModule],
    providers: [DeliverySubsystemReader, DeliveryFieldsService, SubsystemAssociationService, { provide: TicketSupportService, useValue: f.support }],
  })(FeatureModule);
  const app = await NestFactory.createApplicationContext(FeatureModule, { logger: false, abortOnError: false });
  try {
    assert.equal(app.get(DeliveryFieldsService).subsystemReader, app.get(DeliverySubsystemReader));
    const doc = await app.get(SubsystemAssociationService).get(ID, 'owner', false);
    assert.equal(doc.items[0].id, 'base:recS');
  } finally { await app.close(); }
});
test('parking counts are required and a count-only change stays frozen when the archive changes', async () => {
  const f = fixture();
  const set = (channelCount, revision = 0, parkingSpaceCount = 100) =>
    f.service.save(ID, { revision, subsystemIds: ['base:recS'], counts: [{subsystemId:'base:recS', channelCount, parkingSpaceCount}] }, 'owner', false);
  for (const count of [null, 0, -1, 1.5]) await assert.rejects(set(count));
  for (const spaces of [null, 0, -1, 1.5]) await assert.rejects(set(2, 0, spaces));
  await set(2);
  assert.equal((await set(3, 1)).revision, 2);
  f.records[0].fields['通道数'] = 5;
  f.records[0].fields['车位数'] = 120;
  assert.equal((await f.fields.get(ID)).subsystems[0].channelCount, 3);
  assert.equal((await f.fields.get(ID)).subsystems[0].parkingSpaceCount, 100);
  assert.equal((await f.service.get(ID,'owner',false)).selected[0].channelCount, 3);
});
test('pre-execution punch permits the first association and later adjustments', async () => {
  const f = fixture();
  const { debuggingState } = require('../dist/shared/delivery-source/debugging-execution.js');
  const debugging = debuggingState.parse({ visits: [{
    id: 'first', at: '2026-12-16T14:05:00Z', longitude: 113.1, latitude: 23.1,
    address: '实际到访', staffId: OWNER, userId: 'owner', outAt: null, outFile: null,
  }] });
  f.exec().push({ticketId:ID,deliveryNode:'debugging',recordType:'checkin',executionPayload:{preExecution:true,debugging}});
  assert.equal((await f.save()).revision,1);
  assert.equal((await f.service.get(ID,'owner',false)).canEdit,true);
});
test('automatic association waits for missing counts and freezes available counts', async () => {
  const f = fixture();
  f.reader.candidates = async () => ({items:[{id:'base:recS',softwareSystem:'停车收费系统',channelCount:null,parkingSpaceCount:100}]});
  assert.equal(await f.service.autoAssociateProjectSubsystems(ID,'owner'),false);
  f.reader.candidates = async () => ({items:[{id:'base:recS',softwareSystem:'停车收费系统',channelCount:4,parkingSpaceCount:null}]});
  assert.equal(await f.service.autoAssociateProjectSubsystems(ID,'owner'),false);
  f.reader.candidates = async () => ({items:[{id:'base:recS',softwareSystem:'停车收费系统',channelCount:4,parkingSpaceCount:100}]});
  await f.service.autoAssociateProjectSubsystems(ID,'owner');
  assert.equal((await f.fields.get(ID)).subsystems[0].channelCount,4);
  assert.equal((await f.fields.get(ID)).subsystems[0].parkingSpaceCount,100);
});
