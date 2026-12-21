require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const { BadRequestException, ConflictException, ForbiddenException } = require('@nestjs/common');
const Module = require('node:module');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  if (name.startsWith('@shared/')) name = require('path').resolve(__dirname, '../dist/shared', name.slice(8));
  return resolve.call(this, name, parent, ...rest);
};
const schema = require('../dist/server/modules/delivery/legacy/database/schema.js');
const { ProjectAssociationService } = require('../dist/server/modules/delivery/project-association.service.js');
const { DeliveryFieldsService } = require('../dist/server/modules/delivery/legacy/modules/ticket/delivery-fields.service.js');
const { deliveryFieldValuesSchema } = require('../dist/shared/delivery-source/delivery-fields.js');
const { debuggingState } = require('../dist/shared/delivery-source/debugging-execution.js');

const ID = '11111111-1111-4111-8111-111111111111';
const PROJECT = '22222222-2222-4222-8222-222222222222';
const MANAGER = '33333333-3333-4333-8333-333333333333';
const DEBUGGER = '44444444-4444-4444-8444-444444444444';
const EXTERNAL = '55555555-5555-4555-8555-555555555555';

function database() {
  const state = {
    [getTableName(schema.ticket)]: [],
    [getTableName(schema.sysParam)]: [],
    [getTableName(schema.ticketLog)]: [],
    [getTableName(schema.serviceProject)]: [],
    [getTableName(schema.staff)]: [],
    [getTableName(schema.ticketExecRecord)]: [],
    [getTableName(schema.serviceGrid)]: [],
    [getTableName(schema.contract)]: [{ id: 'contract-fixture', docNo: 'SC-CONTRACT', title: '合同夹具' }],
  };
  const dialect = new PgDialect();
  const columnKey = (table, column) => Object.keys(table).find(key => table[key]?.name === column);
  const matches = (table, row, where) => {
    if (!where) return true;
    const query = dialect.sqlToQuery(where);
    for (const [, column, index] of query.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g)) {
      if (row[columnKey(table, column)] !== query.params[Number(index) - 1]) return false;
    }
    for (const [, column, index] of query.sql.matchAll(/COALESCE\("[^"]+"\."([^"]+)",\s*0\)\s*=\s*\$(\d+)/gi)) {
      if ((row[columnKey(table, column)] ?? 0) !== query.params[Number(index) - 1]) return false;
    }
    return true;
  };
  const select = projection => {
    let table, where, limit;
    return {
      from(value) { table = value; return this; },
      where(value) { where = value; return this; },
      limit(value) { limit = value; return this; },
      for() { return this; },
      then(ok, fail) {
        let rows = state[getTableName(table)].filter(row => matches(table, row, where));
        if (limit) rows = rows.slice(0, limit);
        ok(rows.map(row => projection ? Object.fromEntries(Object.entries(projection).map(([key, col]) => [key, row[columnKey(table, col.name)]])) : structuredClone(row)));
      },
    };
  };
  const db = {
    state, select, beforeTransaction: null, failLog: false,
    insert(table) {
      let set;
      const insert = values => {
        if (table === schema.ticketLog && db.failLog) throw new Error('fixture audit failure');
        state[getTableName(table)].push(...(Array.isArray(values) ? values : [values]).map(value => structuredClone(value)));
      };
      return {
        values(values) { set = values; return this; },
        onConflictDoUpdate({ set: conflictSet }) { Object.assign(set, conflictSet); return this; },
        then(ok) { insert(set); ok(); },
      };
    },
    update(table) {
      let patch, where, checked;
      return {
        set(value) { patch = value; return this; },
        where(value) { where = value; checked = false; return this; },
        then(ok) {
          const rows = state[getTableName(table)].filter(row => matches(table, row, where));
          if (!checked && !rows.length) throw new ConflictException('工单已更新，请刷新');
          rows.forEach(row => Object.assign(row, structuredClone(patch)));
          ok(rows.map(row => ({ id: row.id })));
        },
      };
    },
    async transaction(run) {
      if (this.beforeTransaction) { const hook = this.beforeTransaction; this.beforeTransaction = null; hook(); }
      const before = structuredClone(state);
      try {
        return await run(db);
      } catch (error) {
        Object.keys(state).forEach(name => delete state[name]); Object.assign(state, before);
        throw error;
      }
    },
  };
  return db;
}

function fixture() {
  const db = database();
  const row = {
    id: ID, ticketType: 'delivery', projectId: PROJECT, contractId: 'contract-fixture',
    ticketNo: 'SC-CHANGE', title: '旧项目 交付服务',
    dispatchMode: 'onsite', needConstruction: true, deliveryRevision: 1,
    currentNode: 'construction', status: 'pending_dispatch',
    handlerStaffId: DEBUGGER, updatedAt: new Date('2026-12-20T00:00:00Z'), updatedBy: 'old-user',
    deliveryFields: deliveryFieldValuesSchema.parse({
      projectManagerStaffId: MANAGER, debugStaffId: DEBUGGER,
      subsystemIds: ['base:recS'], subsystemCounts: [{ subsystemId: 'base:recS', carparkCount: 1, channelCount: 1 }],
      province: '广东省', city: '佛山市', district: '禅城区', town: '祖庙街道',
      serviceAddress: '旧地址', operatorInfo: '旧运营方',
    }),
  };
  stateRow(db, schema.ticket, row);
  stateRow(db, schema.serviceProject, {
    id: PROJECT, name: '旧项目', source: 'target_base:recOld', projectNo: 'BASE-recOld', status: 'active',
    province: '旧省', city: '旧市', district: '旧区', address: '旧地址',
  });
  stateRow(db, schema.sysParam, {
    paramKey: 'delivery-project-association:' + ID,
    paramValue: JSON.stringify({ mode: 'grid-preparation', gridStaffId: MANAGER, state: 'complete', projectRecordId: 'recOld' }),
  });
  [
    [MANAGER, 'manager', null],
    [DEBUGGER, 'debugger', null],
    [EXTERNAL, 'external', 'provider_engineer'],
  ].forEach(([id, user, staffType]) => stateRow(db, schema.staff, {
    id, status: 'active', platformUserId: user, staffType,
  }));
  const base = {
    async batchGet(table, ids) {
      return table === 'projects' ? [{
        record_id: ids[0], fields: {
          '项目名称': '新项目', '详细地址': '新地址', '省': '新省', '市': '新市', '区／县': '新区',
        },
      }] : [];
    },
  };
  const support = { async getTicketOrThrow(id) { return row; } };
  const fields = new DeliveryFieldsService(db, support);
  const service = new ProjectAssociationService(db, base, {}, {}, {}, {}, {
    notifyProjectChanged: async () => true,
  }, {}, fields);
  return {
    db, service,
    row: () => db.state[getTableName(schema.ticket)][0],
    job: () => JSON.parse(db.state[getTableName(schema.sysParam)][0].paramValue),
    log: () => db.state[getTableName(schema.ticketLog)][0],
  };
}

function stateRow(db, table, row) { db.state[getTableName(table)].push(row); }
const input = { projectRecordId: 'recNew', revision: 1, reason: '  项目迁移  ' };
const change = (fixture, user = 'manager', roles = [], body = input) =>
  fixture.service.change(ID, body, user, roles);

test('change updates project, title, subsystem links, job and audit in one transaction', async () => {
  const current = fixture();
  const result = await change(current, 'debugger', [], { ...input, reason: '项目迁移' });
  assert.deepEqual(result, { success: true, projectId: current.row().projectId, revision: 2 });
  assert.equal(current.row().title, '新项目 交付服务');
  assert.deepEqual(current.row().deliveryFields.subsystemIds, []);
  assert.deepEqual(current.row().deliveryFields.subsystemCounts, []);
  assert.equal(current.row().currentNode, 'construction');
  assert.equal(current.row().status, 'pending_dispatch');
  assert.equal(current.row().deliveryFields.projectManagerStaffId, MANAGER);
  assert.equal(current.row().deliveryFields.operatorInfo, '旧运营方');
  assert.equal(current.job().projectRecordId, 'recNew');
  assert.equal(current.job().changeSequence, 1);
  assert.equal(current.job().changeReason, '项目迁移');
  const audit = JSON.parse(current.log().content);
  assert.equal(audit.from, '旧项目');
  assert.equal(audit.to, '新项目');
  assert.equal(audit.reason, '项目迁移');
});

test('change permission matrix and GET projection match the controlled role rules', async () => {
  const cases = [
    ['manager', ['delivery_manager'], true, ''],
    ['debugger', [], true, ''],
    ['manager', [], true, ''],
    ['external', [], false, '仅管理人员、本单项目负责人或当前内部调试人员可变更项目'],
    ['other', [], false, '仅管理人员、本单项目负责人或当前内部调试人员可变更项目'],
  ];
  for (const [user, roles, permitted, reason] of cases) {
    const current = fixture();
    if (permitted) {
      const document = await current.service.get(ID, user, roles);
      assert.equal(document.canChange, true);
      assert.equal(document.changeLockedReason, '');
      await change(current, user, roles, { ...input, reason: '项目迁移' });
    } else {
      await assert.rejects(() => change(current, user, roles), error =>
        error instanceof ForbiddenException && error.message === reason);
    }
  }
  const terminal = fixture(); terminal.row().status = 'completed';
  assert.equal((await terminal.service.get(ID, 'manager', ['delivery_manager'])).canChange, false);
  await assert.rejects(() => change(terminal, 'manager', ['delivery_manager']), /终态/);
  assert.equal((await terminal.service.get(ID, 'admin', ['aiservice_admin'])).canChange, true);
  await change(terminal, 'admin', ['aiservice_admin'], { ...input, reason: '项目迁移' });
});

test('validation, first-association, same project and optimistic locking reject without writes', async () => {
  for (const body of [
    { projectRecordId: 'bad', revision: 1, reason: '原因' },
    { projectRecordId: 'recNew', revision: -1, reason: '原因' },
    { projectRecordId: 'recNew', revision: 1, reason: ' ' },
    { projectRecordId: 'recNew', revision: 1, reason: 'x'.repeat(501) },
    { projectRecordId: 'recNew', revision: 1, reason: '原因', extra: 1 },
    { projectRecordId: 'recOld', revision: 1, reason: '原因' },
    { projectRecordId: 'recNew', revision: 2, reason: '原因' },
  ]) {
    const f = fixture();
    await assert.rejects(() => change(f, 'manager', [], body), error =>
      error instanceof BadRequestException || error instanceof ConflictException);
    assert.equal(f.row().projectId, PROJECT);
    assert.equal(f.row().deliveryRevision, 1);
    assert.equal(f.db.state[getTableName(schema.ticketLog)].length, 0);
  }
  const unassociated = fixture(); unassociated.row().projectId = null;
  await assert.rejects(change(unassociated), /首次关联/);
});

test('actual debugging execution blocks change while preparation snapshots do not', async () => {
  const preparation = fixture();
  stateRow(preparation.db, schema.ticketExecRecord, {
    ticketId: ID, deliveryNode: 'debugging', recordType: 'procedure', executionPayload: {
      preparation: true, debugging: debuggingState.parse({
        draft: { values: {}, files: { constructionInspection: [{ name: '准备.pdf', url: 'https://example.com/preparation.pdf', filePath: 'debugging/preparation.pdf' }] } },
      }),
    },
  });
  await change(preparation, 'manager', [], { ...input, reason: '项目迁移' });
  for (const execution of [
    {
      visits: [{
        id: 'visit', at: '2026-12-20T10:00:00Z', longitude: 113.1, latitude: 23.1,
        address: '实际地址', staffId: DEBUGGER, userId: 'debugger', outAt: null, outFile: null,
      }],
      done: [], receiptAt: null, customerAt: null, draft: { values: {}, files: {} },
    },
    { visits: [], done: [], receiptAt: '2026-12-20', customerAt: null, draft: { values: {}, files: {} } },
  ]) {
    const blocked = fixture();
    stateRow(blocked.db, schema.ticketExecRecord, {
      ticketId: ID, deliveryNode: 'debugging', recordType: 'procedure',
      executionPayload: { debugging: debuggingState.parse(execution) },
    });
    await assert.rejects(change(blocked), /实际调试执行资料/);
    assert.equal(blocked.row().projectId, PROJECT);
  }
  const historical = fixture();
  stateRow(historical.db, schema.ticketExecRecord, {
    ticketId: ID, deliveryNode: 'debugging', recordType: 'checkin', executionPayload: {},
  });
  await assert.rejects(change(historical), /实际调试执行资料/);
});

test('transaction race and audit failure roll back every change write', async () => {
  const stale = fixture();
  stale.db.beforeTransaction = () => { stale.row().deliveryRevision = 2; };
  await assert.rejects(change(stale), /已更新/);
  assert.equal(stale.row().projectId, PROJECT);
  assert.deepEqual(stale.row().deliveryFields.subsystemIds, ['base:recS']);
  const audit = fixture();
  audit.db.failLog = true;
  await assert.rejects(change(audit), /fixture audit failure/);
  assert.equal(audit.row().projectId, PROJECT);
  assert.equal(audit.job().projectRecordId, 'recOld');
});
