require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const Module = require('node:module');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  if (name.startsWith('@shared/')) name = require('path').resolve(__dirname, '../dist/shared', name.slice(8));
  return resolve.call(this, name, parent, ...rest);
};
const schema = require('../dist/server/modules/delivery/legacy/database/schema.js');
const { ProjectAssociationService } = require('../dist/server/modules/delivery/project-association.service.js');
const { DebugReadinessService } = require('../dist/server/modules/delivery/debug-readiness.service.js');
const { AcceptanceExecutionService } = require('../dist/server/modules/delivery/legacy/modules/ticket/acceptance-execution.service.js');
const { deliveryFieldValuesSchema } = require('../dist/shared/delivery-source/delivery-fields.js');

const ID = '11111111-1111-4111-8111-111111111111';
const OLD_PROJECT = '22222222-2222-4222-8222-222222222222';
const NEW_MANAGER = '77777777-7777-4777-8777-777777777777';
const MANAGER = '33333333-3333-4333-8333-333333333333';
const DEBUGGER = '44444444-4444-4444-8444-444444444444';

function database() {
  const state = {
    [getTableName(schema.ticket)]: [],
    [getTableName(schema.sysParam)]: [],
    [getTableName(schema.ticketLog)]: [],
    [getTableName(schema.serviceProject)]: [],
    [getTableName(schema.staff)]: [],
    [getTableName(schema.ticketExecRecord)]: [],
    [getTableName(schema.serviceGrid)]: [],
    [getTableName(schema.contract)]: [],
    [getTableName(schema.licenseApply)]: [],
  };
  const dialect = new PgDialect();
  const columnKey = (table, name) => Object.keys(table).find(key => table[key]?.name === name);
  const matches = (table, row, where) => {
    if (!where) return true;
    const query = dialect.sqlToQuery(where);
    for (const [, column, index] of query.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g)) {
      if (row[columnKey(table, column)] !== query.params[Number(index) - 1]) return false;
    }
    return true;
  };
  const select = projection => {
    let table;
    let where;
    let limit;
    return {
      from(value) { table = value; return this; },
      where(value) { where = value; return this; },
      limit(value) { limit = value; return this; },
      orderBy() { return this; },
      for() { return this; },
      then(ok) {
        let rows = state[getTableName(table)].filter(row => matches(table, row, where));
        if (limit) rows = rows.slice(0, limit);
        ok(rows.map(row => projection
          ? Object.fromEntries(Object.entries(projection).map(([key, col]) => [key, row[columnKey(table, col.name)]]))
          : structuredClone(row)));
      },
    };
  };
  const db = {
    state,
    select,
    insert(table) {
      let values;
      let conflictSet;
      return {
        values(value) { values = value; return this; },
        onConflictDoUpdate({ set }) { conflictSet = set; return this; },
        onConflictDoNothing() {
          const rows = Array.isArray(values) ? values : [values];
          for (const row of rows) {
            const existingIndex = row.paramKey
              ? state[getTableName(table)].findIndex(item => item.paramKey === row.paramKey)
              : -1;
            if (existingIndex < 0) state[getTableName(table)].push(structuredClone(row));
          }
          return this;
        },
        then(ok) {
          const rows = Array.isArray(values) ? values : [values];
          for (const row of rows) {
            const existingIndex = row.paramKey
              ? state[getTableName(table)].findIndex(item => item.paramKey === row.paramKey)
              : -1;
            if (existingIndex >= 0 && conflictSet) Object.assign(state[getTableName(table)][existingIndex], structuredClone(conflictSet));
            else if (existingIndex < 0) state[getTableName(table)].push(structuredClone(row));
          }
          ok();
        },
      };
    },
    update(table) {
      let patch;
      let where;
      return {
        set(value) { patch = value; return this; },
        where(value) { where = value; return this; },
        returning() {
          const rows = state[getTableName(table)].filter(row => matches(table, row, where));
          rows.forEach(row => Object.assign(row, structuredClone(patch)));
          return Promise.resolve(rows.map(row => ({ id: row.id ?? 'fixture' })));
        },
        then(ok) {
          const rows = state[getTableName(table)].filter(row => matches(table, row, where));
          rows.forEach(row => Object.assign(row, structuredClone(patch)));
          ok(rows.map(row => ({ id: row.id ?? 'fixture' })));
        },
      };
    },
    async transaction(run) {
      const before = structuredClone(state);
      try {
        return await run(db);
      } catch (error) {
        Object.keys(state).forEach(name => delete state[name]);
        Object.assign(state, before);
        throw error;
      }
    },
  };
  return db;
}

function stateRow(db, table, row) {
  db.state[getTableName(table)].push(structuredClone(row));
}

function fixture({ node = 'debugging', status = 'pending_debugging', acceptanceJob = false } = {}) {
  const db = database();
  const row = {
    id: ID, ticketType: 'delivery', projectId: OLD_PROJECT, contractId: null,
    ticketNo: 'SC-WORKFLOW', title: '旧项目 交付服务', createdBy: MANAGER,
    dispatchMode: 'onsite', needConstruction: false, deliveryRevision: 1,
    currentNode: node, status, handlerStaffId: DEBUGGER,
    deliveryFields: deliveryFieldValuesSchema.parse({
      projectManagerStaffId: MANAGER, debugStaffId: DEBUGGER,
      subsystemIds: ['base:recS'], subsystemCounts: [{ subsystemId: 'base:recS', carparkCount: 1, channelCount: 1 }],
      operatorInfo: '运营方', province: '广东省', city: '佛山市', district: '禅城区', town: '祖庙街道',
      manualSource: { acceptanceRequirement: 'offline_customer' },
    }),
  };
  stateRow(db, schema.ticket, row);
  stateRow(db, schema.serviceProject, {
    id: OLD_PROJECT, name: '旧项目', source: 'target_base:recOld', projectNo: 'BASE-recOld', status: 'active',
  });
  stateRow(db, schema.sysParam, {
    id: 'association', paramKey: 'delivery-project-association:' + ID,
    paramValue: JSON.stringify({ state: 'complete', gridStaffId: MANAGER, messageId: 'old-project-card', projectRecordId: 'recOld' }),
  });
  if (acceptanceJob) {
    stateRow(db, schema.sysParam, {
      id: 'acceptance', paramKey: 'delivery-acceptance-task:' + ID,
      paramValue: JSON.stringify({
        requirement: 'offline_customer', userId: 'old-user', staffId: MANAGER, name: '旧验收人',
        state: 'pending', card: 'sent', attempts: 0, note: '原备注', messageId: 'old-acceptance-card',
      }),
    });
  }
  stateRow(db, schema.staff, { id: MANAGER, name: '项目负责人', status: 'active', platformUserId: 'manager', staffType: 'grid_staff' });
  stateRow(db, schema.staff, { id: DEBUGGER, name: '调试人员', status: 'active', platformUserId: 'debugger', staffType: 'grid_staff' });
  stateRow(db, schema.staff, { id: NEW_MANAGER, name: '新项目负责人', status: 'active', platformUserId: 'new-manager', staffType: 'grid_staff' });
  const base = {
    async batchGet(table, ids) {
      if (table !== 'projects') return [];
      return [{ record_id: ids[0], fields: { '项目名称': '新项目', '详细地址': '新地址', '省': '新省', '市': '新市', '区／县': '新区' } }];
    },
  };
  const calls = { cards: [], updates: [] };
  const bot = {
    async associationCard(receiver) { calls.cards.push(receiver); return { message_id: 'new-card-' + calls.cards.length }; },
    async updateCard(messageId) { calls.updates.push(messageId); },
  };
  const auth = { async getBatchLarkUserIds([user]) { return ['lark-' + user]; } };
  const fields = {
    async get() {
      return {
        source: { acceptanceRequirement: 'offline_customer' },
        values: { province: '新省', city: '新市', district: '新区', town: '' },
      };
    },
    async resolveManager() { return { staffId: NEW_MANAGER }; },
  };
  const acceptance = new AcceptanceExecutionService(db, fields, bot, auth);
  const readiness = new DebugReadinessService(db, {});
  const service = new ProjectAssociationService(
    db, base, bot, auth, {}, {}, { notifyProjectChanged: async () => true },
    acceptance, fields, undefined, readiness,
  );
  return { db, row, calls, service, readiness };
}

const changeInput = { projectRecordId: 'recNew', revision: 1, reason: '项目迁移' };

test('项目变更后未选择子系统也可进入待调试，就绪门禁放行', async () => {
  const current = fixture();
  await current.service.change(ID, changeInput, MANAGER, ['delivery_manager']);
  const changed = current.db.state[getTableName(schema.ticket)][0];
  assert.deepEqual(changed.deliveryFields.subsystemIds, []);
  assert.equal(changed.status, 'pending_debugging');
  assert.equal((await current.readiness.requireReady(changed)).ready, true);
});

test('施工链早期状态在项目变更后保持不动', async () => {
  const current = fixture({ node: 'construction', status: 'pending_dispatch' });
  await current.service.change(ID, changeInput, MANAGER, ['delivery_manager']);
  const changed = current.db.state[getTableName(schema.ticket)][0];
  assert.equal(changed.status, 'pending_dispatch');
  assert.equal(changed.currentNode, 'construction');
});

test('验收未提交任务按新规则重派并收口旧卡', async () => {
  const current = fixture({ node: 'acceptance', status: 'pending_acceptance', acceptanceJob: true });
  await current.service.change(ID, changeInput, MANAGER, ['delivery_manager']);
  const record = current.db.state[getTableName(schema.sysParam)].find(item => item.paramKey === 'delivery-acceptance-task:' + ID);
  const job = JSON.parse(record.paramValue);
  assert.equal(job.staffId, NEW_MANAGER);
  assert.equal(job.state, 'pending');
  assert.equal(job.card, 'sent');
  assert.equal(current.db.state[getTableName(schema.ticket)][0].handlerStaffId, NEW_MANAGER);
  assert.deepEqual(current.calls.updates, ['old-acceptance-card']);
  assert.ok(current.calls.cards.includes('lark-new-manager'));
});

test('已提交验收任务保留原任务和资料，不触发重派', async () => {
  const current = fixture({ node: 'acceptance', status: 'pending_acceptance', acceptanceJob: true });
  const record = current.db.state[getTableName(schema.sysParam)].find(item => item.paramKey === 'delivery-acceptance-task:' + ID);
  record.paramValue = JSON.stringify({ ...JSON.parse(record.paramValue), state: 'complete', submittedAt: '2026-12-20T00:00:00Z' });
  await current.service.change(ID, changeInput, MANAGER, ['delivery_manager']);
  const job = JSON.parse(record.paramValue);
  assert.equal(job.state, 'complete');
  assert.deepEqual(current.calls.updates, []);
});
