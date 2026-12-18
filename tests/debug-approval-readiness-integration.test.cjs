require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const { DebugReadinessService } = require('../server/modules/delivery/debug-readiness.service.ts');
const { LicenseParkCodeBackfillService } = require('../server/modules/delivery/legacy/modules/subsystem/license-parkcode-backfill.service.ts');
const { TicketSupportService } = require('../server/modules/delivery/legacy/modules/ticket/ticket-support.service.ts');
const { TicketService } = require('../server/modules/delivery/legacy/modules/ticket/ticket.service.ts');
const { MobileWorkController } = require('../server/modules/delivery/legacy/modules/ticket/mobile-work.controller.ts');
const { debuggingState } = require('../shared/delivery-source/debugging-execution.ts');
const { fixture: executionFixture, now, debugFile } = require('../scripts/check-debugging-inspection-service.cjs');

const dialect = new PgDialect();
const camel = key => key.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
const clone = value => structuredClone(value);
const worker = '11111111-1111-4111-8111-111111111111';
const reassignedWorker = '22222222-2222-4222-8222-222222222222';

function application(target = 'recMain', overrides = {}) {
  const instance = 'approval-' + target;
  return {
    id: 'license-' + target,
    applyStatus: 1,
    feishuStatus: 'APPROVED',
    feishuInstanceCode: instance,
    createdAt: new Date('2026-12-16T00:00:00Z'),
    updatedAt: new Date('2026-12-16T00:00:00Z'),
    parkCode: null,
    applyPayload: {
      subsystem_id: target,
      subsystem_ref: { source: 'base', id: target, projectIds: ['recProject'] },
      pro_name: target,
      park_code: '',
      extension_projects: [],
    },
    ...overrides,
  };
}

function approved(application, target = 'recMain', code = 'PARK-A') {
  application.applyPayload.parkcode_backfill = {
    version: 1,
    instanceCode: application.feishuInstanceCode,
    approvalStatus: 'APPROVED',
    status: 'completed',
    results: [{
      targetId: target,
      source: 'main',
      rowIndex: null,
      status: 'completed',
      approvedCode: code,
      officialCode: code,
      evidence: { instanceCode: application.feishuInstanceCode, widgetId: 'widget17333032187190001' },
    }],
  };
  return application;
}

function fixture(options = {}) {
  const ticket = {
    id: 'ticket-1', ticketType: 'delivery', currentNode: 'debugging',
    status: 'pending_debug_approval', dispatchMode: 'onsite', needConstruction: false,
    projectId: 'project-1', deliveryRevision: 3, updatedAt: new Date('2026-12-16T00:00:00Z'),
    createdAt: new Date('2026-12-16T00:00:00Z'),
    deliveryFields: { subsystemIds: ['base:recMain'], debugStaffId: worker, operatorInfo: '运营方/管理方' },
    constructionExecution: null,
    ...options.ticket,
  };
  const rows = {
    dly_ticket: [clone(ticket)],
    dly_license_apply: clone(options.applications ?? [approved(application())]),
    dly_service_project: [{ id: 'project-1', source: 'target_base:recProject', projectNo: 'BASE-recProject' }],
    dly_ticket_exec_record: clone(options.records ?? []),
    dly_ticket_log: [],
    dly_license_flow_log: [],
  };
  const matches = (row, predicate, tableName) => {
    if (!predicate) return true;
    const { sql, params } = dialect.sqlToQuery(predicate);
    for (const match of sql.matchAll(/"([^"]+)"\."([^"]+)"\s*(?:=|IS NOT DISTINCT FROM)\s*\$(\d+)/g)) {
      if (match[1] !== tableName) continue;
      if (match[2] === 'handler_staff_id' && sql.includes("->>'debugStaffId'")) {
        const actor = params[Number(match[3]) - 1];
        if (row.handlerStaffId !== actor && !Object.values(row.deliveryFields ?? {}).includes(actor)) return false;
        continue;
      }
      if (row[camel(match[2])] !== params[Number(match[3]) - 1]) return false;
    }
    const revision = sql.match(/COALESCE\("dly_ticket"\."delivery_revision",\s*0\)\s*=\s*\$(\d+)/);
    if (revision && (row.deliveryRevision ?? 0) !== params[Number(revision[1]) - 1]) return false;
    return true;
  };
  const db = {
    rows,
    writes: [],
    transactionDepth: 0,
    beforeTransaction: null,
    select: projection => ({
      from: table => {
        const tableName = getTableName(table);
        let predicate, limit = Infinity, sort = false;
        const query = {
          where: value => { predicate = value; return query; },
          limit: value => { limit = value; return query; },
          orderBy: () => { sort = true; return query; },
          leftJoin: () => query,
          for: () => query,
          then: (resolve, reject) => Promise.resolve().then(() => {
            let result = (rows[tableName] ?? []).filter(row => matches(row, predicate, tableName));
            if (sort && tableName === 'dly_license_apply')
              result = [...result].sort((left, right) => right.createdAt - left.createdAt || right.id.localeCompare(left.id));
            return result.slice(0, limit).map(row => projection
              ? Object.fromEntries(Object.entries(projection).map(([key, column]) => [key, clone(row[camel(column.name)])]))
              : clone(row));
          }).then(resolve, reject),
        };
        return query;
      },
    }),
    update: table => ({
      set: patch => ({
        where: predicate => {
          const tableName = getTableName(table);
          const run = () => {
            const result = (rows[tableName] ?? []).filter(row => matches(row, predicate, tableName));
            for (const row of result) {
              Object.assign(row, clone(patch));
              db.writes.push({ table: tableName, patch: clone(patch) });
            }
            return clone(result);
          };
          return { returning: async () => run(), then: (resolve, reject) => Promise.resolve().then(run).then(resolve, reject) };
        },
      }),
    }),
    insert: table => ({
      values: value => Promise.resolve().then(() => {
        const tableName = getTableName(table);
        rows[tableName].push(clone(value));
        db.writes.push({ table: tableName, inserted: clone(value) });
      }),
    }),
    execute: async () => [],
    transaction: async action => {
      if (db.beforeTransaction) {
        const before = db.beforeTransaction;
        db.beforeTransaction = null;
        before();
      }
      db.transactionDepth++;
      try { return await action(db); }
      finally { db.transactionDepth--; }
    },
  };
  const records = Object.fromEntries((options.targetIds ?? ['recMain']).map(id => [id, {
    record_id: id,
    fields: {
      '业务系统名称': id,
      '业务系统parkcode': options.officialCode === undefined ? 'PARK-A' : options.officialCode,
      '所属项目': ['recProject'],
    },
  }]));
  const base = {
    writes: [],
    failRead: false,
    async batchGet(_key, ids) {
      if (this.failRead) throw Error('controlled Base read failure');
      return ids.map(id => records[id]).filter(Boolean).map(clone);
    },
    async writeApprovedSubsystemParkCode(id, parkCode) {
      const row = records[id];
      if (!row) throw Error('missing target');
      const previous = row.fields['业务系统parkcode'];
      if (previous === parkCode) return { result: 'already', row: clone(row), previous };
      if (previous) return { result: 'conflict', row: clone(row), previous };
      row.fields['业务系统parkcode'] = parkCode;
      this.writes.push({ id, parkCode });
      return { result: 'written', row: clone(row), previous };
    },
  };
  const readiness = new DebugReadinessService(db, base);
  return { db, rows, base, records, readiness, ticket: rows.dly_ticket[0] };
}

test('real approved backfill then readiness reconciliation advances once and preserves roles', async () => {
  const current = application();
  const env = fixture({ officialCode: '', applications: [current] });
  const before = await env.readiness.inspect(env.ticket);
  assert.equal(before.ready, false);
  assert.equal(env.db.writes.length, 0, 'read-only readiness must not write');
  let callbackCount = 0;
  const coordinate = env.readiness.reconcileTargets.bind(env.readiness);
  env.readiness.reconcileTargets = async ids => {
    assert.equal(env.db.transactionDepth, 0, 'ticket coordination must run after backfill transaction completes');
    callbackCount++;
    return coordinate(ids);
  };
  const backfill = new LicenseParkCodeBackfillService(env.db, env.base, env.readiness);
  const form = JSON.stringify([{ id: 'widget17333032187190001', value: 'PARK-A' }]);
  const state = await backfill.processApproved(env.rows.dly_license_apply[0], form);
  assert.equal(state.status, 'completed');
  assert.equal(callbackCount, 1);
  assert.equal(env.ticket.status, 'pending_debugging');
  assert.equal(env.ticket.deliveryRevision, 4);
  assert.equal(env.ticket.deliveryFields.debugStaffId, worker);
  assert.equal(env.rows.dly_ticket_log.length, 1);
  await env.readiness.reconcileTicket(env.ticket.id);
  assert.equal(env.ticket.deliveryRevision, 4);
  assert.equal(env.rows.dly_ticket_log.length, 1);
});

test('an approved current instance with an older-instance success record remains blocked', async () => {
  const license = approved(application());
  license.feishuInstanceCode = 'approval-new';
  const env = fixture({ applications: [license] });
  const result = await env.readiness.inspect(env.ticket);
  assert.equal(result.ready, false);
  await assert.rejects(env.readiness.requireReady(env.ticket), /审批|回填/);
  assert.equal(env.db.writes.length, 0);
});

test('a newer pending application for the same target cannot borrow an older approved record', async () => {
  const older = approved(application());
  const newer = application('recMain', {
    id: 'newer', feishuStatus: 'PENDING', createdAt: new Date('2026-12-16T01:00:00Z'),
  });
  const env = fixture({ applications: [older, newer] });
  assert.equal((await env.readiness.inspect(env.ticket)).ready, false);
});

test('all associated targets must succeed; partial state can still validate its own successful target', async () => {
  const license = approved(application());
  license.applyPayload.extension_projects = [{
    subsystem_id: 'recTwo',
    subsystem_ref: { source: 'base', id: 'recTwo', projectIds: ['recProject'] },
    pro_name: 'recTwo',
  }];
  license.applyPayload.parkcode_backfill.status = 'partial';
  const env = fixture({
    applications: [license], targetIds: ['recMain', 'recTwo'],
    ticket: { deliveryFields: { subsystemIds: ['base:recMain', 'base:recTwo'], operatorInfo: '运营方/管理方' } },
  });
  const result = await env.readiness.inspect(env.ticket);
  assert.equal(result.ready, false);
  assert.deepEqual(result.targets.map(target => target.ready), [true, false]);
  env.ticket.deliveryFields.subsystemIds = ['base:recMain'];
  assert.equal((await env.readiness.inspect(env.ticket)).ready, true);
});

test('official code divergence, unavailable archive, missing targets and source-only codes fail closed', async () => {
  const mismatch = fixture({ officialCode: 'OTHER-CODE' });
  assert.equal((await mismatch.readiness.inspect(mismatch.ticket)).ready, false);
  const unavailable = fixture();
  unavailable.base.failRead = true;
  assert.equal((await unavailable.readiness.inspect(unavailable.ticket)).ready, false);
  const missing = fixture({ targetIds: [] });
  assert.equal((await missing.readiness.inspect(missing.ticket)).ready, false);
  const source = fixture({ officialCode: '' });
  source.records.recMain.fields['来源parkcode'] = 'PARK-A';
  assert.equal((await source.readiness.inspect(source.ticket)).ready, false);
});

test('approval and backfill do not skip construction, and later construction completion uses same readiness', async () => {
  const env = fixture({ ticket: { needConstruction: true, currentNode: 'construction', status: 'in_progress' } });
  await env.readiness.reconcileTicket(env.ticket.id);
  assert.equal(env.ticket.currentNode, 'construction');
  assert.equal(env.ticket.status, 'in_progress');
  assert.equal(env.db.writes.length, 0);
  env.ticket.currentNode = 'debugging';
  env.ticket.status = 'pending_debug_approval';
  assert.equal((await env.readiness.inspect(env.ticket)).ready, false);
  env.ticket.constructionExecution = { completedAt: '2026-12-16T01:00:00Z' };
  assert.equal((await env.readiness.inspect(env.ticket)).ready, true);
  await env.readiness.reconcileTicket(env.ticket.id);
  assert.equal(env.ticket.status, 'pending_debugging');
});

test('prior real execution protects task and snapshot despite missing new approval proof', async () => {
  const env = fixture({
    applications: [],
    records: [{
      ticketId: 'ticket-1', deliveryNode: 'debugging', recordType: 'checkin',
      executionPayload: { debugging: { visits: [{ at: '2026-12-16T01:00:00Z' }] } },
    }],
  });
  const result = await env.readiness.inspect(env.ticket);
  assert.equal(result.protected, true);
  assert.equal(result.ready, true);
  await env.readiness.reconcileTicket(env.ticket.id);
  assert.equal(env.ticket.deliveryRevision, 3);
  assert.equal(env.db.writes.length, 0);
});

test('cancelled, completed and acceptance tasks cannot be revived by a completed backfill', async () => {
  for (const override of [
    { status: 'cancelled' }, { status: 'completed' }, { currentNode: 'acceptance', status: 'pending_acceptance' },
  ]) {
    const env = fixture({ ticket: override });
    await env.readiness.reconcileTicket(env.ticket.id);
    assert.equal(env.db.writes.length, 0);
    assert.equal(env.ticket.status, override.status);
  }
});

test('optimistic reconciliation does not overwrite a concurrent new role or status', async () => {
  const env = fixture();
  env.db.beforeTransaction = () => {
    env.ticket.deliveryRevision = 4;
    env.ticket.status = 'in_progress';
    env.ticket.deliveryFields.debugStaffId = reassignedWorker;
  };
  await env.readiness.reconcileTicket(env.ticket.id);
  assert.equal(env.ticket.status, 'in_progress');
  assert.equal(env.ticket.deliveryFields.debugStaffId, reassignedWorker);
  assert.equal(env.rows.dly_ticket_log.length, 0);
});

for (const [name, mutate] of [
  ['unknown backfill evidence version', license => { license.applyPayload.parkcode_backfill.version = 99; }],
  ['payload main ID disagrees with explicit Base reference', license => { license.applyPayload.subsystem_id = 'recDifferent'; }],
  ['result is labelled as an extension despite being the main target', license => {
    license.applyPayload.parkcode_backfill.results[0].source = 'extension';
    license.applyPayload.parkcode_backfill.results[0].rowIndex = 0;
  }],
  ['result cites an unrelated approval widget', license => {
    license.applyPayload.parkcode_backfill.results[0].evidence.widgetId = 'unrelated-widget';
  }],
]) {
  test(`unverifiable success proof is blocked: ${name}`, async () => {
    const license = approved(application());
    mutate(license);
    const env = fixture({ applications: [license] });
    const result = await env.readiness.inspect(env.ticket);
    assert.equal(result.ready, false, name);
    assert.equal(env.db.writes.length, 0);
  });
}

test('legacy procedure record without snapshot preserves actual pre-existing execution', async () => {
  const env = fixture({
    applications: [],
    records: [{
      ticketId: 'ticket-1', deliveryNode: 'debugging', recordType: 'procedure',
      executionPayload: { operation: 'legacy-device-debugging' },
    }],
  });
  assert.equal((await env.readiness.inspect(env.ticket)).protected, true);
  await env.readiness.reconcileTicket(env.ticket.id);
  assert.equal(env.ticket.deliveryRevision, 3);
  assert.equal(env.db.writes.length, 0);
});

test('a changed approval or a newly divergent formal value is rechecked under ticket coordination', async () => {
  const pending = fixture();
  pending.db.beforeTransaction = () => {
    pending.rows.dly_license_apply[0].feishuStatus = 'PENDING';
  };
  await pending.readiness.reconcileTicket(pending.ticket.id);
  assert.equal(pending.ticket.status, 'pending_debug_approval');
  assert.equal(pending.ticket.deliveryRevision, 3);
  assert.equal(pending.rows.dly_ticket_log.length, 0);

  const divergent = fixture();
  divergent.db.beforeTransaction = () => {
    divergent.records.recMain.fields['业务系统parkcode'] = 'CHANGED-AFTER-READ';
  };
  await divergent.readiness.reconcileTicket(divergent.ticket.id);
  assert.equal(divergent.ticket.status, 'pending_debug_approval');
  assert.equal(divergent.ticket.deliveryRevision, 3);
  assert.equal(divergent.rows.dly_ticket_log.length, 0);
});

function waitingExecution() {
  const current = executionFixture({ debugMode: 'onsite', needConstruction: false, state: { appointmentAt: now } });
  current.row.status = 'pending_debug_approval';
  current.row.dispatchMode = 'onsite';
  current.row.needConstruction = false;
  current.row.projectId = 'project-1';
  current.row.deliveryFields = { ...clone(current.fieldDoc.values), subsystemIds: ['base:recMain'], operatorInfo: '运营方/管理方' };
  current.fieldDoc.values.subsystemIds = ['base:recMain'];
  const env = fixture({ applications: [], ticket: current.row });
  current.service.readinessService = env.readiness;
  return { current, env };
}

test('actual debugging command endpoint blocks formal execution actions without a ready approval', async () => {
  const actions = [
    { action: 'depart', longitude: 113, latitude: 23 },
    { action: 'sign', longitude: 113, latitude: 23 },
    { action: 'task', task: 'inspection', draft: { values: {}, files: {} } },
    { action: 'receipt' },
    { action: 'temporary', longitude: 113, latitude: 23, file: debugFile },
  ];
  for (const command of actions) {
    const { current, env } = waitingExecution();
    const before = clone(current.state);
    await assert.rejects(current.send(command), /审批|回填|ParkCode/);
    assert.equal(current.row.deliveryRevision, 0, command.action + ' changed ticket revision');
    assert.equal(current.snapshots.length, 0, command.action + ' wrote snapshot');
    assert.equal(current.logs.length, 0, command.action + ' wrote log');
    assert.deepEqual(current.state, before);
    assert.equal(env.db.writes.length, 0);
  }
});

test('waiting approval permits preparation saves without starting debugging or bypassing readiness', async () => {
  const { current, env } = waitingExecution();
  const draft = { values: { equipmentConsistent: '一致' }, files: {} };
  await current.send({ action: 'save', draft });
  assert.deepEqual(current.state.draft, draft);
  assert.equal(current.row.status, 'pending_debug_approval');
  assert.equal(current.row.deliveryRevision, 1);
  assert.equal(current.state.visits.length, 0);
  assert.deepEqual(current.state.done, []);
  assert.equal(current.snapshots[0].executionPayload.preparation, true);
  assert.equal(env.db.writes.length, 0);
  await assert.rejects(current.send({ action: 'sign', longitude: 113, latitude: 23 }), /审批|回填|ParkCode/);
});

test('actual debugging appointment remains available, waiting GET stays read-only, and permission denial wins', async () => {
  const { current, env } = waitingExecution();
  const initial = await current.get();
  assert.equal(initial.status, 'pending_debug_approval');
  assert.equal(initial.readiness.ready, false);
  assert.equal(current.snapshots.length, 0);
  let inspected = 0;
  const inspect = env.readiness.inspect.bind(env.readiness);
  env.readiness.inspect = async (...args) => { inspected++; return inspect(...args); };
  await assert.rejects(current.send({ action: 'sign', longitude: 113, latitude: 23 }, 'other'), /仅本工单/);
  assert.equal(inspected, 0, 'unauthorized actor reached approval and archive inspection');
  const appointment = '2026-12-17T10:00:00.000Z';
  await current.send({ action: 'appointment', appointmentAt: appointment });
  assert.equal(current.state.appointmentAt, appointment);
  assert.equal(current.row.status, 'pending_debug_approval');
  assert.equal(current.row.deliveryRevision, 1);
  assert.equal(current.snapshots.length, 1);
});

test('actual PC filtering, H5 list and H5 detail project the same waiting and ready status without GET writes', async () => {
  const env = fixture({ applications: [], ticket: { status: 'pending_debugging' } });
  const support = new TicketSupportService(env.db, undefined, env.readiness);
  support.loadNameMaps = async () => ({
    projectName: new Map(), customerName: new Map(), staffName: new Map(), providerName: new Map(),
  });
  support.loadStaffNames = async () => new Map();
  const tickets = new TicketService(env.db, support);
  const source = executionFixture({ debugMode: 'onsite', needConstruction: false, state: {} }).fieldDoc;
  source.values = { ...source.values, ...env.ticket.deliveryFields };
  const mobile = new MobileWorkController(
    env.db, { actor: async () => worker }, support, { get: async () => clone(source) },
    { plannedTask: async () => null, plannedTasks: async () => new Map(), candidateIds: async () => [] },
    { state: async () => debuggingState.parse({}) }, env.readiness,
  );
  const request = { userContext: { userId: 'worker-platform', roles: [] } };
  for (const [expected, applications] of [
    ['pending_debug_approval', []],
    ['pending_debugging', [approved(application())]],
  ]) {
    env.rows.dly_license_apply = applications;
    const matching = await tickets.listTickets({ ticketType: 'delivery', status: expected });
    const opposite = await tickets.listTickets({
      ticketType: 'delivery', status: expected === 'pending_debugging' ? 'pending_debug_approval' : 'pending_debugging',
    });
    assert.equal(matching.total, 1);
    assert.equal(matching.items[0].status, expected);
    assert.equal(opposite.total, 0);
    const list = await mobile.list(request);
    const detail = await mobile.detail(env.ticket.id, request);
    const label = expected === 'pending_debugging' ? '待调试' : '待审批及编码回填';
    assert.equal(list[0].tasks.find(task => task.id === 'debugging').progress, label);
    assert.equal(detail.tasks.find(task => task.id === 'debugging').progress, label);
    assert.equal(detail.context.status, expected);
    assert.equal(env.ticket.status, 'pending_debugging', 'GET must not persist a projected state');
    assert.equal(env.ticket.deliveryRevision, 3);
    assert.equal(env.db.writes.length, 0);
  }
});
