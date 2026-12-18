require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const root = path.resolve(__dirname, '../..');
const schema = require(path.join(root, 'dist/server/modules/delivery/legacy/database/schema.js'));
const { readDeliveryFieldValues } = require(path.join(root, 'dist/shared/delivery-source/delivery-fields.js'));
const { debugPreparationMissing, isExternalDebugStaff } = require(path.join(root, 'dist/server/modules/delivery/debug-preparation.js'));
const { ProjectAssociationService } = require(path.join(root, 'dist/server/modules/delivery/project-association.service.js'));
const { DebugTaskNotificationService } = require(path.join(root, 'dist/server/modules/delivery/debug-task-notification.service.js'));
const { DebugReadinessService, hasDebugExecution } = require(path.join(root, 'dist/server/modules/delivery/debug-readiness.service.js'));

const ticketId = '11111111-1111-4111-8111-111111111111';
const internal = '22222222-2222-4222-8222-222222222222';
const external = '33333333-3333-4333-8333-333333333333';
const manager = '44444444-4444-4444-8444-444444444444';

function database(initial) {
  const state = structuredClone(initial);
  const dialect = new PgDialect();
  const column = (table, name) => Object.keys(table).find(key => table[key]?.name === name);
  const matches = (table, row, where) => {
    if (!where) return true;
    const query = dialect.sqlToQuery(where);
    for (const [, name, index] of query.sql.matchAll(/"[^"]+"\."?([a-z_]+)"?\s*=\s*\$(\d+)/g)) {
      const key = column(table, name);
      if (key && row[key] !== query.params[Number(index) - 1]) return false;
    }
    for (const [, name, index] of query.sql.matchAll(/COALESCE\("[^"]+"\."?([a-z_]+)"?,\s*0\)\s*=\s*\$(\d+)/gi)) {
      const key = column(table, name);
      if (key && (row[key] ?? 0) !== query.params[Number(index) - 1]) return false;
    }
    return true;
  };
  const db = { state };
  db.select = projection => {
    let table;
    let where;
    let limit;
    const chain = {
      from(value) { table = value; return this; },
      where(value) { where = value; return this; },
      limit(value) { limit = value; return this; },
      for() { return this; },
      then(resolve, reject) {
        try {
          let rows = (state[getTableName(table)] ?? []).filter(row => matches(table, row, where));
          if (limit) rows = rows.slice(0, limit);
          resolve(structuredClone(projection
            ? rows.map(row => Object.fromEntries(Object.entries(projection).map(([key, col]) => [key, row[column(table, col.name)]])))
            : rows));
        } catch (error) { reject(error); }
      },
    };
    return chain;
  };
  db.update = table => {
    let patch;
    let where;
    const apply = () => {
    return (state[getTableName(table)] ?? []).filter(row => matches(table, row, where))
      .map(row => { Object.assign(row, structuredClone(patch)); return { id: row.id }; });
    };
    const chain = {
      set(value) { patch = value; return this; },
      where(value) { where = value; return this; },
      returning: async() => apply(),
      then: (resolve, reject) => Promise.resolve().then(apply).then(resolve, reject),
    };
    return chain;
  };
  db.insert = table => {
    const insert = value => { (state[getTableName(table)] ??= []).push(structuredClone(value)); };
    return { values: value => ({
      onConflictDoNothing: async() => insert(value),
      then: (resolve, reject) => Promise.resolve().then(() => insert(value)).then(resolve, reject),
    }) };
  };
  db.transaction = async work => work(db);
  return db;
}

function operatorFixture({ staffId = internal, actorRole = false } = {}) {
  const person = staffId === external
    ? { id: external, staffType: 'provider_engineer', providerId: 'provider', status: 'active', platformUserId: 'external-user' }
    : { id: staffId, staffType: 'internal_engineer', providerId: null, status: 'active', platformUserId: 'worker' };
  const db = database({
    [getTableName(schema.ticket)]: [{
      id: ticketId, ticketNo: 'SC-FOCUS', ticketType: 'delivery', currentNode: 'debugging',
      status: 'pending_subsystem', dispatchMode: 'onsite', needConstruction: false,
      projectId: 'project-id',
      deliveryRevision: 1, updatedAt: new Date('2026-12-17T00:00:00Z'),
      deliveryFields: readDeliveryFieldValues({
        debugStaffId: staffId,
        projectManagerStaffId: manager,
        subsystemIds: ['base:recFixture'],
      }),
    }],
    [getTableName(schema.staff)]: [person, {
      id: manager, staffType: 'grid_staff', providerId: null, status: 'active', platformUserId: 'manager-user',
    }],
    [getTableName(schema.ticketExecRecord)]: [], [getTableName(schema.ticketLog)]: [],
  });
  const messages = [];
  const bot = { associationCard: async(...args) => { messages.push(args); return { message_id: 'om-operator' }; } };
  const auth = { getBatchLarkUserIds: async ids => ids.map(id => 'lark-' + id) };
  const notifications = new DebugTaskNotificationService(db, bot, auth);
  const service = new ProjectAssociationService(db, {}, bot, auth, {}, notifications, {}, {});
  return { db, service, notifications, messages, row: () => db.state[getTableName(schema.ticket)][0], logs: () => db.state[getTableName(schema.ticketLog)] };
}

test('association operator save allows preparation snapshots but blocks actual execution records', async () => {
  const preparation = operatorFixture();
  preparation.db.state[getTableName(schema.ticketExecRecord)].push({
    ticketId, deliveryNode: 'debugging', recordType: 'procedure',
    executionPayload: { debugging: { draft: { values: { equipmentConsistent: '一致' } } }, preparation: true },
  });
  const saved = await preparation.service.saveOperator(ticketId, {
    revision: 1, operatorInfo: '准备期补充',
  }, 'worker', false);
  assert.equal(saved.operatorInfo, '准备期补充');

  const actual = operatorFixture();
  actual.db.state[getTableName(schema.ticketExecRecord)].push({
    ticketId, deliveryNode: 'debugging', recordType: 'procedure',
    executionPayload: { debugging: { draft: { values: { equipmentConsistent: '一致' } } } },
  });
  await assert.rejects(actual.service.saveOperator(ticketId, {
    revision: 1, operatorInfo: '执行后修改',
  }, 'worker', false), /已有调试执行记录/);
});

test('association operator save authorizes internal worker, PM fallback and manager while rejecting external worker', async () => {
  const internalSave = operatorFixture();
  const saved = await internalSave.service.saveOperator(ticketId, {
    revision: 1, operatorInfo: '运营方/管理方',
  }, 'worker', false);
  assert.equal(saved.revision, 2);
  assert.deepEqual(saved.missingFields, []);
  assert.equal(internalSave.row().deliveryFields.operatorInfo, '运营方/管理方');
  assert.equal(internalSave.row().deliveryRevision, 2);
  assert.equal(internalSave.logs()[0].action, 'association_operator_info_saved');
  assert.equal(internalSave.messages.length, 1);
  assert.equal(internalSave.messages[0][0], 'lark-worker');
  assert.match(internalSave.messages[0][1].header.title.content, /新的调试任务/);
  const executionJob = internalSave.db.state[getTableName(schema.sysParam)].find(item =>
    item.paramKey === 'delivery-debug-notification:' + ticketId + ':execution:2:' + internal);
  assert.equal(JSON.parse(executionJob.paramValue).state, 'sent');
  await assert.rejects(internalSave.service.saveOperator(ticketId, {
    revision: 1, operatorInfo: '旧版本',
  }, 'worker', false), /已被其他人修改|已更新/);

  const externalSave = operatorFixture({ staffId: external });
  await assert.rejects(externalSave.service.saveOperator(ticketId, {
    revision: 1, operatorInfo: '外部本人填写',
  }, 'external-user', false), /项目负责人|内部调试人员/);
  const managerSave = operatorFixture({ staffId: external });
  const result = await managerSave.service.saveOperator(ticketId, {
    revision: 1, operatorInfo: '项目负责人代填',
  }, 'manager-user', false);
  assert.equal(result.operatorInfo, '项目负责人代填');
  const adminSave = operatorFixture();
  await adminSave.service.saveOperator(ticketId, { revision: 1, operatorInfo: '管理员修正' }, 'admin', true);
  assert.equal(adminSave.row().deliveryFields.operatorInfo, '管理员修正');
});

test('address change refreshes the pending grid association card for the current grid target', async () => {
  const db = database({
    [getTableName(schema.ticket)]: [{
      id: ticketId, ticketNo: 'SC-ADDRESS', title: '地址夹具', ticketType: 'delivery',
      status: 'pending_project', dispatchMode: 'onsite', needConstruction: true,
      deliveryRevision: 0, deliveryFields: readDeliveryFieldValues({ serviceAddress: '最新服务地址' }),
    }],
    [getTableName(schema.sysParam)]: [{
      id: 'association-job', paramKey: 'delivery-project-association:' + ticketId,
      paramValue: JSON.stringify({ mode: 'grid-preparation', gridStaffId: internal, gridId: 'old-grid', name: '旧网格员', state: 'pending', card: 'sent' }),
    }],
    [getTableName(schema.staff)]: [{ id: manager, staffType: 'grid_staff', providerId: null, status: 'active', platformUserId: 'manager-user' }],
    [getTableName(schema.ticketLog)]: [],
  });
  const messages = [];
  const bot = { associationCard: async(...args) => { messages.push(args); return { message_id: 'om-address' }; } };
  const auth = { getBatchLarkUserIds: async ids => ids.map(id => 'lark-' + id) };
  const notifications = new DebugTaskNotificationService(db, bot, auth);
  const sent = await notifications.resendAssociationAddress(ticketId, 'operator', { staffId: manager, gridId: 'new-grid' });
  assert.equal(sent, true);
  assert.equal(messages.length, 1);
  assert.equal(messages[0][0], 'lark-manager-user');
  assert.match(messages[0][1].elements[0].text.content, /最新服务地址/);
  const job = JSON.parse(db.state[getTableName(schema.sysParam)][0].paramValue);
  assert.equal(job.card, 'sent');
  assert.equal(job.gridStaffId, manager);
  assert.equal(job.gridId, 'new-grid');
  assert.equal(job.addressSeq, 1);
  assert.equal(db.state[getTableName(schema.ticketLog)][0].action, 'project_association_address_refresh');
});

test('readiness reports missing operator and preserves historical execution', async () => {
  const row = {
    id: ticketId, ticketType: 'delivery', dispatchMode: 'onsite', currentNode: 'debugging',
    status: 'pending_debugging', projectId: 'project-id', deliveryRevision: 1,
    deliveryFields: readDeliveryFieldValues({ subsystemIds: ['base:recFixture'] }),
  };
  const db = database({ [getTableName(schema.ticketExecRecord)]: [] });
  const readiness = new DebugReadinessService(db, {});
  const missingOperator = await readiness.inspect(row);
  assert.equal(missingOperator.ready, false);
  assert.equal(missingOperator.reason, '请填写运营方/管理方');
  assert.deepEqual(debugPreparationMissing(row), ['运营方/管理方']);
  assert(hasDebugExecution({ debugging: { visits: [{ at: '2026-12-17T00:00:00Z' }] } }));
});

test('transfer routing keeps complete assignments on execution cards and incomplete ones on preparation cards', () => {
  const source = fs.readFileSync(path.join(root, 'server/modules/delivery/legacy/modules/ticket/debugging-transfer.service.ts'), 'utf8');
  assert.match(source, /isDebugPreparationComplete\(row\)/);
  assert.match(source, /enqueuePreparation/);
  assert.match(source, /fields\.projectManagerStaffId/);
  const notification = fs.readFileSync(path.join(root, 'server/modules/delivery/debug-task-notification.service.ts'), 'utf8');
  assert.match(notification, /kind: 'debug-info'/);
  assert.match(notification, /请补齐调试准备信息/);
  assert.match(notification, /debugAssociationUrl/);
  assert(!isExternalDebugStaff({ staffType: 'internal_engineer', providerId: null }));
  assert(isExternalDebugStaff({ staffType: 'internal_engineer', providerId: 'provider' }));
});
