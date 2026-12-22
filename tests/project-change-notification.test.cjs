require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  if (name.startsWith('@shared/')) {
    name = require('path').resolve(__dirname, '../dist/shared', name.slice(8));
  }
  return resolve.call(this, name, parent, ...rest);
};

const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const schema = require('../dist/server/modules/delivery/legacy/database/schema.js');
const { ProjectAssociationService } = require('../dist/server/modules/delivery/project-association.service.js');
const { DebugTaskNotificationService } = require('../dist/server/modules/delivery/debug-task-notification.service.js');
const { deliveryFieldValuesSchema } = require('../dist/shared/delivery-source/delivery-fields.js');

const ID = '11111111-1111-4111-8111-111111111111';
const OLD_PROJECT = '22222222-2222-4222-8222-222222222222';
const MANAGER = '33333333-3333-4333-8333-333333333333';
const DEBUGGER = '44444444-4444-4444-8444-444444444444';
const EXTERNAL = '55555555-5555-4555-8555-555555555555';
const IDLE_STAFF = '66666666-6666-4666-8666-666666666666';
const CONSTRUCTOR = '77777777-7777-4777-8777-777777777777';

function database() {
  const data = {
    dly_ticket: [],
    dly_sys_param: [],
    dly_ticket_log: [],
    dly_service_project: [],
    dly_staff: [],
    dly_ticket_exec_record: [],
    dly_service_grid: [],
    dly_contract: [],
  };
  const dialect = new PgDialect();
  const column = (table, name) => Object.entries(table).find(([, value]) => value?.name === name)?.[0];
  const matches = (table, row, predicate) => {
    if (!predicate) return true;
    const query = dialect.sqlToQuery(predicate);
    for (const [, name, index] of query.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g)) {
      if (row[column(table, name)] !== query.params[Number(index) - 1]) return false;
    }
    const qualified = query.sql.matchAll(/"dly_sys_param"\."([a-z_]+)"\s*=\s*\$(\d+)/g);
    for (const [, name, index] of qualified) {
      if (row[column(table, name)] !== query.params[Number(index) - 1]) return false;
    }
    const like = query.sql.match(/"param_key" LIKE \$(\d+)/);
    if (like && !row.paramKey.startsWith(query.params[Number(like[1]) - 1].slice(0, -1))) return false;
    return true;
  };
  const select = projection => {
    let table, predicate, rowCount;
    return {
      from(value) { table = value; return this; },
      where(value) { predicate = value; return this; },
      limit(value) { rowCount = value; return this; },
      for() { return this; },
      then(ok, fail) {
        let rows = data[getTableName(table)].filter(row => matches(table, row, predicate));
        if (rowCount) rows = rows.slice(0, rowCount);
        ok(rows.map(row => projection
          ? Object.fromEntries(Object.entries(projection).map(([name, value]) => [name, row[column(table, value.name)]]))
          : structuredClone(row)));
      },
    };
  };
  const db = {
    data, select,
    async transaction(work) { return work(db); },
    insert(table) {
      let values, upsert;
      const run = () => {
        const rows = Array.isArray(values) ? values : [values];
        for (const row of rows) {
          const index = row.paramKey ? data[getTableName(table)].findIndex(existing => existing.paramKey === row.paramKey) : -1;
          if (index < 0) data[getTableName(table)].push(structuredClone(row));
          else if (upsert) Object.assign(data[getTableName(table)][index], structuredClone(upsert));
        }
        return [];
      };
      const api = {
        values(value) { values = value; return this; },
        onConflictDoNothing() { run(); return this; },
        onConflictDoUpdate({ set }) { upsert = set; run(); return this; },
        then(ok) { run(); ok(); },
      };
      return api;
    },
    update(table) {
      return {
        set(patch) {
          return {
            where(predicate) {
              const run = () => {
                const rows = data[getTableName(table)].filter(row => matches(table, row, predicate));
                rows.forEach(row => Object.assign(row, structuredClone(patch)));
                return rows.map(() => ({ id: 'fixture' }));
              };
              return { returning: run, then: ok => Promise.resolve(run()).then(ok) };
            },
          };
        },
      };
    },
  };
  return db;
}

function fixture({ debugStaffId = DEBUGGER, managerPlatformUserId = 'manager' } = {}) {
  const db = database();
  const staff = [
    [MANAGER, 'manager', managerPlatformUserId, 'grid_staff'],
    [DEBUGGER, 'debugger', 'debugger', 'grid_staff'],
    [EXTERNAL, 'external', 'external', 'provider_engineer'],
    [IDLE_STAFF, 'idle', null, 'grid_staff'],
    [CONSTRUCTOR, 'constructor', 'constructor', 'grid_staff'],
  ].map(([id, name, platformUserId, staffType]) => ({
    id, name, platformUserId, staffType, status: 'active',
  }));
  db.data.dly_staff.push(...staff);
  db.data.dly_service_project.push({
    id: OLD_PROJECT, name: '旧项目', source: 'target_base:recOld', projectNo: 'BASE-recOld', status: 'active',
  });
  const row = {
    id: ID, ticketType: 'delivery', projectId: OLD_PROJECT, ticketNo: 'SC-CHANGE',
    title: '旧项目 交付服务', dispatchMode: 'onsite', needConstruction: true,
    deliveryRevision: 1, currentNode: 'debugging', status: 'pending_debugging', handlerStaffId: DEBUGGER,
    deliveryFields: deliveryFieldValuesSchema.parse({
      projectManagerStaffId: MANAGER, debugStaffId, subsystemIds: ['base:recS'],
      subsystemCounts: [{ subsystemId: 'base:recS', carparkCount: 1, channelCount: 1 }],
    }),
  };
  db.data.dly_ticket.push(row);
  db.data.dly_sys_param.push({
    id: 'association', paramKey: 'delivery-project-association:' + ID,
    paramValue: JSON.stringify({
      state: 'complete', gridStaffId: MANAGER, messageId: 'old-card', changeSequence: 0,
    }), createdBy: 'manager',
  });
  db.data.dly_sys_param.push({
    id: 'sent-card', paramKey: 'delivery-debug-notification:' + ID + ':execution:1:' + DEBUGGER,
    paramValue: JSON.stringify({ ticketId: ID, staffId: DEBUGGER, operator: 'manager', state: 'sent', attempts: 0, messageId: 'execution-card' }),
  });
  const base = {
    async batchGet(_, ids) {
      return [{
        record_id: ids[0], fields: { '项目名称': '新项目', '详细地址': '新地址', '省': '新省', '市': '新市', '区／县': '新区' },
      }];
    },
  };
  const lark = {
    manager: 'lark-manager', debugger: 'lark-debugger',
    external: 'lark-external', constructor: 'lark-constructor',
  };
  const calls = { cards: [], updates: [] };
  const bot = {
    async associationCard(...args) { calls.cards.push(args); return { message_id: 'message-' + calls.cards.length }; },
    async updateCard(...args) { calls.updates.push(args); },
  };
  const auth = { async getBatchLarkUserIds([user]) { return [lark[user] ?? null]; } };
  const notifications = new DebugTaskNotificationService(db, bot, auth);
  const service = new ProjectAssociationService(db, base, bot, auth, {}, {}, notifications, {}, {});
  return { db, row, calls, service, notifications };
}

const input = { projectRecordId: 'recNew', revision: 1, reason: '项目迁移' };
const changeJobs = current => current.db.data.dly_sys_param
  .filter(row => row.paramKey.includes(':project-change:1'))
  .map(row => JSON.parse(row.paramValue));
const changeJob = current => changeJobs(current)[0];
const associationJob = current => JSON.parse(
  current.db.data.dly_sys_param.find(row => row.paramKey === 'delivery-project-association:' + ID).paramValue,
);

test('change notification notifies the current debug owner and voids the old preparation card', async () => {
  const current = fixture();
  await current.service.change(ID, input, 'manager', ['delivery_manager']);
  const job = changeJob(current);
  assert.equal(job.state, 'sent');
  assert.equal(job.staffId, DEBUGGER);
  assert.equal(current.calls.cards.length, 1);
  assert.equal(current.calls.cards[0][0], 'lark-debugger');
  assert.equal(current.calls.cards[0][3], 'user_id');
  assert.match(current.calls.cards[0][1].elements[0].text.content, /新项目：新项目/);
  assert.match(current.calls.cards[0][1].elements[0].text.content, /变更原因：项目迁移/);
  assert.equal(associationJob(current).changeVoided, true);
  assert.equal(current.calls.updates.length, 2);
  assert.equal(current.calls.updates[0][0], 'old-card');
  assert.equal(current.calls.updates[1][0], 'execution-card');
});

test('external debug owner redirects to the project manager', async () => {
  const current = fixture({ debugStaffId: EXTERNAL });
  await current.service.change(ID, input, 'manager', []);
  const job = changeJob(current);
  assert.equal(job.state, 'sent');
  assert.equal(job.staffId, MANAGER);
  assert.equal(current.calls.cards[0][0], 'lark-manager');
  assert.equal(current.calls.updates.some(([id]) => id === 'old-card'), false);
});

test('变更卡重试复核工单节点、状态和实际收件人，未变化才补发', async () => {
  for (const condition of ['node','status','owner','unchanged']) {
    const current = fixture({debugStaffId:IDLE_STAFF});
    await current.service.change(ID, input, 'manager', ['delivery_manager']);
    const pending = changeJob(current);
    assert.equal(pending.state, 'failed');
    const item = current.db.data.dly_sys_param.find(r => r.paramKey.includes(':project-change:1'));
    delete pending.nextAttemptAt;
    item.paramValue = JSON.stringify(pending);
    current.db.data.dly_staff.find(s => s.id === IDLE_STAFF).platformUserId = 'debugger';
    if (condition === 'node') current.row.currentNode = 'acceptance';
    if (condition === 'status') current.row.status = 'in_progress';
    if (condition === 'owner') current.row.deliveryFields.debugStaffId = EXTERNAL;
    await current.notifications.deliver(ID);
    assert.equal(changeJob(current).state, condition === 'unchanged' ? 'sent' : 'cancelled');
    assert.equal(current.calls.cards.length, condition === 'unchanged' ? 1 : 0);
    if (condition !== 'unchanged') assert.deepEqual(current.calls.updates, []);
  }
});

test('终态工单由管理员更正项目时不触发变更卡或旧卡更新', async () => {
  for (const status of ['completed','closed','cancelled']) {
    const current = fixture();
    current.row.status = status;
    await current.service.change(ID, input, 'admin', ['aiservice_admin']);
    assert.equal(current.row.title, '新项目 交付服务');
    assert.deepEqual(current.calls, {cards:[],updates:[]});
    assert.equal(current.db.data.dly_sys_param.some(r => r.paramKey.includes(':project-change:')), false);
  }
});

test('no-debug order notifies the project manager', async () => {
  const current = fixture();
  current.row.dispatchMode = 'none';
  current.row.currentNode = 'acceptance';
  await current.service.change(ID, input, 'manager', ['delivery_manager']);
  assert.equal(changeJob(current).staffId, MANAGER);
  assert.equal(changeJob(current).state, 'sent');
  assert.equal(current.calls.cards[0][0], 'lark-manager');
});

test('same owner only informs and does not void the card', async () => {
  const current = fixture({ debugStaffId: MANAGER });
  await current.service.change(ID, input, 'manager', []);
  const job = changeJob(current);
  assert.equal(job.oldStaffId, undefined);
  assert.notEqual(associationJob(current).changeVoided, true);
  assert.equal(current.calls.updates.filter(call => call[0] === 'old-card').length, 0);
});

test('project-change outbox is idempotent by ticket and change sequence', async () => {
  const current = fixture();
  await current.service.change(ID, input, 'manager', []);
  await current.notifications.notifyProjectChanged(ID, 'manager', {
    changeSequence: 2, changeReason: '项目迁移', oldProjectName: '旧项目', newProjectName: '新项目',
    oldStaffId: MANAGER,
  });
  assert.equal(current.calls.cards.length, 1);
});

test('待施工派单变更只刷新原工单信息，不推送施工人员', async () => {
  const current = fixture();
  current.row.currentNode = 'construction';
  current.row.status = 'pending_dispatch';
  await current.service.change(ID, input, 'manager', ['delivery_manager']);
  assert.equal(current.row.title, '新项目 交付服务');
  assert.equal(changeJobs(current).length, 0);
  assert.equal(current.calls.cards.length, 0);
  assert.deepEqual(current.calls.updates.map(([id]) => id), ['execution-card']);
  assert.equal(associationJob(current).changeVoided, undefined);
});

test('待施工变更通知已派单的施工与调试负责人', async () => {
  const current = fixture();
  current.row.currentNode = 'construction';
  current.row.status = 'pending_construction';
  current.row.deliveryFields.constructionStaffId = CONSTRUCTOR;
  await current.service.change(ID, input, 'manager', ['delivery_manager']);
  const jobs = changeJobs(current);
  assert.deepEqual(jobs.map(job => job.staffId).sort(), [CONSTRUCTOR, DEBUGGER].sort());
  assert(jobs.every(job => job.state === 'sent'));
  assert.deepEqual(current.calls.cards.map(card => card[0]).sort(), ['lark-constructor', 'lark-debugger']);
});

test('待关联子系统变更通知项目负责人核对新项目资料', async () => {
  const current = fixture();
  current.row.currentNode = 'debugging';
  current.row.status = 'pending_subsystem';
  await current.service.change(ID, input, 'manager', ['delivery_manager']);
  const jobs = changeJobs(current);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].staffId, MANAGER);
  assert.equal(jobs[0].state, 'sent');
  assert.equal(current.calls.cards[0][0], 'lark-manager');
  assert.match(current.calls.cards[0][1].elements[0].text.content, /请核对新项目资料及子系统关联/);
});

test('待调试审批阶段不可变更项目', async () => {
  const current = fixture();
  current.row.currentNode = 'debugging';
  current.row.status = 'pending_debug_approval';
  const document = await current.service.get(ID, 'manager', ['delivery_manager']);
  assert.equal(document.canChange, false);
  assert.match(document.changeLockedReason, /待调试审批/);
  for (const [user, roles] of [['manager', ['delivery_manager']], ['admin', ['aiservice_admin']]]) {
    await assert.rejects(() => current.service.change(ID, input, user, roles), /待调试审批/);
  }
  assert.equal(changeJobs(current).length, 0);
  assert.equal(current.calls.cards.length, 0);
});

test('已接单、已预约纠错时通知受影响人员', async () => {
  for (const status of ['accepted', 'appointed']) {
    const current = fixture();
    current.row.currentNode = 'construction';
    current.row.status = status;
    current.row.deliveryFields.constructionStaffId = CONSTRUCTOR;
    await current.service.change(ID, input, 'manager', ['delivery_manager']);
    const jobs = changeJobs(current);
    assert.deepEqual(jobs.map(job => job.staffId).sort(), [CONSTRUCTOR, DEBUGGER].sort());
    assert(jobs.every(job => job.state === 'sent'));
    assert.deepEqual(current.calls.cards.map(card => card[0]).sort(), ['lark-constructor', 'lark-debugger']);
  }
});

test('failure remains retryable and does not block the business change', async () => {
  const current = fixture({ debugStaffId: IDLE_STAFF });
  await current.service.change(ID, input, 'manager', ['delivery_manager']);
  const job = changeJob(current);
  assert.equal(job.state, 'failed');
  assert.equal(job.attempts, 1);
  assert.match(job.error, /飞书账号未绑定/);
  assert.equal(current.db.data.dly_ticket.find(row => row.id === ID).title, '新项目 交付服务');
});
