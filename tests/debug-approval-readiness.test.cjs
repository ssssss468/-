require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const { DebugReadinessService, hasDebugExecution } = require('../server/modules/delivery/debug-readiness.service.ts');
const { LICENSE_PARK_CODE_WIDGET, LICENSE_EXTENSION_PARK_CODE_WIDGET } = require('../shared/delivery-source/license-parkcode-backfill.ts');
const dialect = new PgDialect();
const camel = value => value.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
const ticketId = '11111111-1111-4111-8111-111111111111';
test('explicit preparation drafts do not bypass readiness, while legacy and actual execution remain protected', () => {
  const debugging = { draft: { values: { equipmentConsistent: '一致' }, files: {} } };
  assert.equal(hasDebugExecution({ debugging }), true);
  assert.equal(hasDebugExecution({ debugging, preparation: true }), false);
  for (const facts of [{ visits: [{}] }, { done: ['inspection'] }, { departedAt: '2026-12-16' }, { receiptAt: '2026-12-16' }])
    assert.equal(hasDebugExecution({ debugging: { ...debugging, ...facts }, preparation: true }), true);
});

function approved(target = 'recMain', official = 'PARK-1') {
  return {
    id: 'apply-1', createdAt: new Date(), feishuStatus: 'APPROVED', applyStatus: 2, feishuInstanceCode: 'current',
    applyPayload: {
      subsystem_id: target, subsystem_ref: { source: 'base', id: target, projectIds: ['recProject'] },
      parkcode_backfill: {
        version: 1, instanceCode: 'current', approvalStatus: 'APPROVED', status: 'completed',
        results: [{ targetId: target, source: 'main', rowIndex: null, status: 'completed', approvedCode: official,
          officialCode: official, evidence: { instanceCode: 'current', widgetId: LICENSE_PARK_CODE_WIDGET } }],
      },
    },
  };
}

function fixture(options = {}) {
  const row = {
    id: ticketId, ticketType: 'delivery', currentNode: 'debugging', status: 'pending_debug_approval',
    dispatchMode: 'onsite', needConstruction: false, projectId: 'project-1', updatedAt: new Date(),
    deliveryRevision: 7, deliveryFields: { subsystemIds: ['base:recMain'], operatorInfo: '运营方/管理方' }, constructionExecution: {},
    ...options.row,
  };
  const rows = {
    dly_ticket: [row], dly_license_apply: options.applications ?? [approved()],
    dly_ticket_exec_record: options.records ?? [], dly_ticket_log: [],
    dly_service_project: [{ id: 'project-1', projectNo: 'BASE-recProject', source: 'target_base:recProject' }],
  };
  let operations = 0;
  const matching = (record, predicate, table) => {
    if (!predicate || table === 'dly_license_apply' || table === 'dly_ticket_exec_record') return true;
    const query = dialect.sqlToQuery(predicate), params = query.params;
    if (table === 'dly_service_project') return record.id === params[0];
    if (table === 'dly_ticket') {
      if (query.sql.includes('"ticket_type"')) return record.ticketType === 'delivery';
      if (record.id !== params[0]) return false;
      if (query.sql.includes('COALESCE')) return record.status === params[2] && record.deliveryRevision === params[3];
    }
    return true;
  };
  const db = {
    select: projection => ({ from: table => {
      const name = getTableName(table);
      assert.ok(rows[name], 'Unhandled table ' + name);
      let predicate, size, ordering;
      const chain = {
        where: condition => { predicate = condition; return chain; },
        limit: value => { size = value; return chain; },
        orderBy: (...items) => { ordering = items; return chain; },
        for: () => chain,
        then: (resolve, reject) => Promise.resolve().then(() => {
          if (name === 'dly_ticket' && options.lockConflict && !projection) rows.dly_ticket[0].deliveryRevision++;
          let values = rows[name].filter(record => matching(record, predicate, name));
          if (name === 'dly_license_apply' && ordering) values = [...values].sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
          if (name === 'dly_ticket' && projection && predicate) {
            const query = dialect.sqlToQuery(predicate);
            if (query.sql.includes(' > ')) values = values.filter(record => record.id > query.params.at(-1));
          }
          if (size) values = values.slice(0, size);
          return values.map(record => projection ? Object.fromEntries(Object.entries(projection).map(([key, column]) => [key, record[camel(column.name)]])) : structuredClone(record));
        }).then(resolve, reject),
      };
      return chain;
    } }),
    update: table => ({ set: patch => ({ where: condition => ({ returning: async () => {
      const selected = rows[getTableName(table)].filter(record => matching(record, condition, getTableName(table)));
      for (const record of selected) { Object.assign(record, structuredClone(patch)); operations++; }
      return selected.map(record => ({ id: record.id }));
    } }) }) }),
    insert: table => ({ values: async input => { rows[getTableName(table)].push(structuredClone(input)); operations++; } }),
    transaction: action => action(db),
  };
  const formal = options.formal ?? [{ record_id: 'recMain', fields: { '业务系统parkcode': 'PARK-1', '所属项目': ['recProject'] } }];
  const base = { batchGet: async () => { if (options.baseFail) throw Error('base unavailable'); return formal; } };
  return { row, rows, db, base, service: new DebugReadinessService(db, base), get writes() { return operations; } };
}

test('current APPROVED and confirmed formal ParkCode makes preparation ready without GET writes', async () => {
  const env = fixture();
  const result = await env.service.inspect(env.row);
  assert.equal(result.ready, true);
  assert.equal(result.status, 'pending_debugging');
  assert.equal(env.writes, 0);
  assert.deepEqual(result.reasons, []);
});

test('unsubmitted software authorization stays out of approval status', async () => {
  const env = fixture({ applications: [] });
  const result = await env.service.inspect(env.row);
  assert.equal(result.ready, false);
  assert.equal(result.status, 'pending_subsystem');
  assert.match(result.reason, /请先发起软件授权/);
  const pending = approved();
  pending.feishuStatus = 'PENDING';
  const submitted = fixture({ applications: [pending] });
  const waiting = await submitted.service.inspect(submitted.row);
  assert.equal(waiting.status, 'pending_debug_approval');
  assert.match(waiting.reason, /等待当前软件授权审批通过/);
});

test('approval pending, rejected, canceled, old instance, failed write and changed code fail closed', async () => {
  for (const mutation of [
    app => app.feishuStatus = 'PENDING',
    app => app.feishuStatus = 'REJECTED',
    app => app.applyStatus = 6,
    app => app.feishuInstanceCode = 'new-instance',
    app => app.applyPayload.parkcode_backfill.results[0].status = 'failed',
    app => app.applyPayload.parkcode_backfill.results[0].officialCode = 'OTHER',
    app => app.applyPayload.parkcode_backfill.version = 0,
    app => app.applyPayload.subsystem_id = 'recWrong',
    app => app.applyPayload.parkcode_backfill.results[0].source = 'extension',
    app => app.applyPayload.parkcode_backfill.results[0].evidence.widgetId = 'wrong-widget',
  ]) {
    const app = approved();
    mutation(app);
    const env = fixture({ applications: [app] });
    assert.equal((await env.service.inspect(env.row)).ready, false);
    await assert.rejects(env.service.requireReady(env.row), /./);
    assert.equal(env.writes, 0);
  }
});

test('formal missing, foreign project, demo or source failure cannot use application code', async () => {
  for (const options of [
    { formal: [] },
    { formal: [{ record_id: 'recMain', fields: { '业务系统parkcode': '', '所属项目': ['recProject'] } }] },
    { formal: [{ record_id: 'recMain', fields: { '业务系统parkcode': 'PARK-1', '所属项目': ['recForeign'] } }] },
    { formal: [{ record_id: 'recMain', fields: { '业务系统parkcode': 'PARK-1', '所属项目': ['recProject'], '演示数据': true } }] },
    { baseFail: true },
  ]) {
    const env = fixture(options);
    assert.equal((await env.service.inspect(env.row)).ready, false);
  }
});

test('newer related pending request blocks historical approval, unrelated applications do not qualify', async () => {
  const old = approved(), fresh = approved();
  old.createdAt = new Date('2026-12-15');
  fresh.createdAt = new Date('2026-12-16');
  fresh.feishuStatus = 'PENDING';
  const env = fixture({ applications: [old, fresh] });
  assert.equal((await env.service.inspect(env.row)).ready, false);
  const other = fixture({ applications: [approved('recOther')] });
  assert.equal((await other.service.inspect(other.row)).ready, false);
});

test('waiting explanation uses the official subsystem name with an ordinal fallback and retains diagnostic target ID', async () => {
  const env = fixture({ applications: [], formal: [{ record_id: 'recMain', fields: {
    '业务系统parkcode': 'PARK-1', '所属项目': ['recProject'], '业务系统名称': '东区停车子系统',
  } }] });
  const named = await env.service.inspect(env.row);
  assert.match(named.reason, /^东区停车子系统：/);
  assert.equal(named.reason.includes('base:recMain'), false);
  assert.equal(named.targets[0].id, 'base:recMain');
  env.base.batchGet = async () => [{ record_id: 'recMain', fields: { '业务系统parkcode': 'PARK-1', '所属项目': ['recProject'] } }];
  assert.match((await env.service.inspect(env.row)).reason, /^关联子系统第1项：/);
});

test('each associated main and extension requires its own matching successful target evidence', async () => {
  const app = approved();
  app.applyPayload.extension_projects = [{ subsystem_id: 'recOne', subsystem_ref: { source: 'base', id: 'recOne', projectIds: ['recProject'] } }];
  app.applyPayload.parkcode_backfill.results.push({
    targetId: 'recOne', source: 'extension', rowIndex: 0, status: 'completed', approvedCode: 'PARK-2',
    officialCode: 'PARK-2', evidence: { instanceCode: 'current', widgetId: LICENSE_EXTENSION_PARK_CODE_WIDGET },
  });
  const env = fixture({ applications: [app], row: { deliveryFields: { subsystemIds: ['base:recMain', 'base:recOne'], operatorInfo: '运营方/管理方' } },
    formal: [{ record_id: 'recMain', fields: { '业务系统parkcode': 'PARK-1', '所属项目': ['recProject'] } },
      { record_id: 'recOne', fields: { '业务系统parkcode': 'PARK-2', '所属项目': ['recProject'] } }] });
  assert.equal((await env.service.inspect(env.row)).ready, true);
  env.rows.dly_license_apply[0].applyPayload.parkcode_backfill.results[1].rowIndex = 1;
  assert.equal((await env.service.inspect(env.row)).ready, false);
});

test('unassociated subsystem no longer blocks readiness, construction gate still applies', async () => {
  const unlinked = fixture({ row: { deliveryFields: { subsystemIds: [], operatorInfo: '运营方/管理方' } } });
  const ready = await unlinked.service.inspect(unlinked.row);
  assert.equal(ready.ready, true);
  assert.equal(ready.status, 'pending_debugging');
  const none = fixture({ row: { needConstruction: true, deliveryFields: { subsystemIds: [], operatorInfo: '运营方/管理方' } } });
  const building = await none.service.inspect(none.row);
  assert.equal(building.ready, false);
  assert.equal(building.status, 'pending_debug_approval');
  assert.match(building.reason, /施工完成/);
  const pendingConstruction = fixture({ row: { currentNode: 'construction', needConstruction: true } });
  await pendingConstruction.service.reconcileTicket(pendingConstruction.row.id);
  assert.equal(pendingConstruction.writes, 0);
  const incomplete = fixture({ row: { needConstruction: true } });
  assert.match((await incomplete.service.inspect(incomplete.row)).reason, /施工完成/);
  const complete = fixture({ row: { needConstruction: true, constructionExecution: { completedAt: new Date().toISOString() } } });
  assert.equal((await complete.service.inspect(complete.row)).ready, true);
});

test('real execution or terminal states preserve progress; legacy in_progress without facts waits', async () => {
  for (const records of [
    [{ recordType: 'procedure', executionPayload: { debugging: { visits: [{ at: 'now' }] } } }],
    [{ recordType: 'procedure', executionPayload: { debugging: { pendingDeparture: { at: 'now' } } } }],
    [{ recordType: 'procedure', executionPayload: { debugging: { draft: { values: { note: '已施工' } } } } }],
    [{ recordType: 'procedure', executionPayload: { old: 'history' } }],
  ]) {
    const env = fixture({ applications: [], records, row: { status: 'in_progress' } });
    const result = await env.service.inspect(env.row);
    assert.equal(result.preserved, true);
    await env.service.reconcileTicket(env.row.id);
    assert.equal(env.writes, 0);
  }
  const legacy = fixture({ applications: [], row: { status: 'in_progress' } });
  assert.equal((await legacy.service.inspect(legacy.row)).status, 'pending_subsystem');
  for (const status of ['completed', 'closed', 'cancelled', 'pending_customer_acceptance', 'pending_internal_acceptance']) {
    const env = fixture({ row: { status } });
    await env.service.reconcileTicket(env.row.id);
    assert.equal(env.writes, 0);
  }
});

test('reconciliation is idempotent and changes only status/version/log; a concurrent winner is preserved', async () => {
  const env = fixture();
  const before = structuredClone(env.row);
  await env.service.reconcileTicket(env.row.id);
  assert.equal(env.row.status, 'pending_debugging');
  assert.equal(env.row.deliveryRevision, 8);
  assert.deepEqual(env.row.deliveryFields, before.deliveryFields);
  assert.deepEqual(env.row.constructionExecution, before.constructionExecution);
  assert.equal(env.rows.dly_ticket_log.length, 1);
  await env.service.reconcileTicket(env.row.id);
  assert.equal(env.rows.dly_ticket_log.length, 1);
  const conflict = fixture({ lockConflict: true });
  await conflict.service.reconcileTicket(conflict.row.id);
  assert.equal(conflict.writes, 0);
});

test('reverse event order and temporary official failure can recover without repeating authorization', async () => {
  const env = fixture({ formal: [] });
  assert.equal((await env.service.inspect(env.row)).ready, false);
  env.base.batchGet = async () => [{ record_id: 'recMain', fields: { '业务系统parkcode': 'PARK-1', '所属项目': ['recProject'] } }];
  await env.service.reconcileTargets(['recMain']);
  assert.equal(env.row.status, 'pending_debugging');
  assert.equal(env.rows.dly_ticket_log.length, 1);
});

test('round-robin scan proceeds beyond a fixed earliest 100 rows', async () => {
  const env = fixture({ applications: [] });
  env.rows.dly_ticket = Array.from({ length: 205 }, (_, index) => ({
    ...structuredClone(env.row), id: String(index).padStart(36, '0'), status: 'pending_subsystem', deliveryFields: { subsystemIds: [] },
  }));
  const visited = [];
  env.service.reconcileTicket = async id => { visited.push(id); };
  await env.service.reconcileWaiting();
  await env.service.reconcileWaiting();
  await env.service.reconcileWaiting();
  assert.equal(new Set(visited).size, 205);
  assert.equal(env.writes, 0);
});

test('construction inspection inherited files and an appointment alone are not actual execution', () => {
  assert.equal(hasDebugExecution({ debugging: { appointmentAt: '2026-12-16', draft: { files: { constructionInspection: [{}] } } } }), false);
  assert.equal(hasDebugExecution({ debugging: { draft: { files: { fieldPhoto: [{}] } } } }), true);
});

test('actual debugging command rejects an unapproved receipt and keeps ordinary permissions first', async () => {
  const { DebuggingExecutionService } = require('../server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts');
  const { debuggingState } = require('../shared/delivery-source/debugging-execution.ts');
  const env = fixture({ applications: [] });
  const document = {
    revision: 7, canEdit: true, fields: { debugMode: 'onsite', projectId: 'project-1', values: { subsystemIds: ['base:recMain'], operatorInfo: '运营方/管理方' }, subsystems: [] },
    state: debuggingState.parse({ appointmentAt: '2026-12-17T01:00:00Z' }),
  };
  const service = new DebuggingExecutionService(env.db, { getTicketOrThrow: async () => env.row }, {}, undefined, undefined, undefined, undefined, undefined, env.service);
  service.get = async () => structuredClone(document);
  service.actor = async () => ({ id: 'staff-1' });
  const command = { action: 'receipt', revision: 7 };
  await assert.rejects(service.command(ticketId, command, 'user'), /等待当前软件授权审批通过/);
  document.canEdit = false;
  await assert.rejects(service.command(ticketId, command, 'intruder'), /仅本工单调试执行人员/);
  assert.equal(env.writes, 0);
});

test('construction transition uses approved readiness without reusing the incomplete construction snapshot', async () => {
  const { ConstructionExecutionService } = require('../server/modules/delivery/legacy/modules/ticket/construction-execution.service.ts');
  const env = fixture({ row: { currentNode: 'construction', needConstruction: true } });
  const fields = { get: async () => ({ debugMode: 'onsite', values: { subsystemIds: ['base:recMain'], debugStaffId: 'debug-worker' } }) };
  const service = new ConstructionExecutionService(env.db, { getTicketOrThrow: async () => env.row }, fields, {}, {}, {}, undefined, undefined, env.service);
  const next = await service.nextNode(ticketId);
  assert.equal(next.currentNode, 'debugging');
  assert.equal(next.status, 'pending_debugging');
  assert.equal(next.handlerStaffId, 'debug-worker');
  env.rows.dly_license_apply = [];
  assert.equal((await service.nextNode(ticketId)).status, 'pending_subsystem');
  assert.equal(env.writes, 0);
});

test('approved backfill coordinates affected targets only after its transaction commits', async () => {
  const { LicenseParkCodeBackfillService } = require('../server/modules/delivery/legacy/modules/subsystem/license-parkcode-backfill.service.ts');
  const env = fixture();
  let inTransaction = false;
  env.db.execute = async () => [];
  env.db.transaction = async action => {
    inTransaction = true;
    try { return await action(env.db); } finally { inTransaction = false; }
  };
  let targets;
  const service = new LicenseParkCodeBackfillService(env.db, {}, {
    reconcileTargets: async selected => {
      assert.equal(inTransaction, false);
      targets = selected;
    },
  });
  service.processLocked = async () => ({
    results: [{ targetId: 'recMain', status: 'completed' }, { targetId: 'recFailed', status: 'failed' }],
  });
  await service.processApproved(env.rows.dly_license_apply[0], []);
  assert.deepEqual(targets, ['recMain']);
});
