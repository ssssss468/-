const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');
const modules = new Map();

function load(file) {
  file = path.resolve(file);
  if (modules.has(file)) return modules.get(file).exports;
  const loaded = new Module(file, module);
  modules.set(file, loaded);
  loaded.paths = Module._nodeModulePaths(root);
  const native = loaded.require.bind(loaded);
  loaded.require = id => {
    if (id === '@nestjs/common') return {
      BadRequestException: class extends Error {},
      ConflictException: class extends Error {},
      ForbiddenException: class extends Error {},
      Inject: () => () => {},
      Injectable: () => () => {},
      Optional: () => () => {},
    };
    if (id === '@lark-apaas/fullstack-nestjs-core') return {Inject: () => () => {}};
    if (id === 'drizzle-orm') return {and:(...terms)=>terms.filter(Boolean), desc:()=>null, eq:(column,value)=>({column,value}), inArray:(column,values)=>({column,values}), or:(...terms)=>terms.filter(Boolean)};
    if (id.endsWith('/database/schema')) return {
      ticket:{kind:'ticket'},
      ticketExecRecord:{kind:'record', ticketId:'ticketId', staffId:'staffId', procedureName:'procedureName', actionName:'actionName', happenedAt:'happenedAt', id:'id'},
      ticketLog:{},
    };
    if (id.startsWith('@shared/')) return load(root + '/shared/' + id.slice(8) + '.ts');
    if (id.startsWith('./')) return load(path.resolve(path.dirname(file), id) + '.ts');
    return native(id);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022},
  }).outputText, file);
  return loaded.exports;
}

const {readDeliveryFieldValues} = load(root + '/shared/delivery-source/delivery-fields.ts');
const {mobileTasks} = load(root + '/server/modules/delivery/legacy/modules/ticket/mobile-work.tasks.ts');
const {completedAssistTickets} = load(root + '/server/modules/delivery/legacy/modules/ticket/mobile-work.assist.ts');
const {getAssistWork, saveAssistWork} = load(root + '/server/modules/delivery/legacy/modules/ticket/assist-work-hours.ts');

const ticketId = 'bd000000-0000-4000-8000-000000000001';
const actor = 'bd000000-0000-4000-8000-000000000002';
const worker = 'bd000000-0000-4000-8000-000000000003';
const row = () => ({
  id: ticketId,
  ticketType: 'delivery',
  currentNode: 'pending_project',
  status: 'pending_project',
  deliveryRevision: 3,
  deliveryFields: readDeliveryFieldValues({assistDebugStaffId: actor, debugStaffId: worker}),
});

function database(records = [], savedRow = row()) {
  const state = {rows:[savedRow], records};
  const compare = term => terms => Array.isArray(terms) ? terms.find(item => item?.column === term)?.value : terms?.column === term ? terms.value : undefined;
  const ticketIdOf = compare('ticketId');
  const staffIdOf = compare('staffId');
  const procedureOf = compare('procedureName');
  const idOf = compare('id');
  const source = table => table?.kind === 'record' ? state.records : state.rows;
  const project = (table, selection, records) => records.map(record => {
    if (table?.kind !== 'record') return record;
    if (selection && 'ticketId' in selection && 'payload' in selection) return {ticketId:record.ticketId, payload:record.executionPayload};
    if (selection && 'payload' in selection) return {payload:record.executionPayload};
    return record;
  });
  const includesRevision = value => {
    if (typeof value === 'string') return value.includes('COALESCE') ? value : undefined;
    if (Array.isArray(value)) return value.map(includesRevision).find(Boolean);
    if (value && typeof value === 'object') return Object.values(value).map(includesRevision).find(Boolean);
    return undefined;
  };
  const db = {
    select(selection) {
      return {from(table) {
        return {where(terms) {
          const matchingRecords = source(table).filter(item => idOf(terms) === undefined || item.id === idOf(terms));
          const matching = project(table, selection, matchingRecords);
          return {
            async *[Symbol.iterator]() { yield *matching; },
            limit:async() => matching,
            orderBy:() => ({limit:async() => matching}),
            then:(resolve, reject) => Promise.resolve(matching).then(resolve, reject),
          };
        }};
      }};
    },
    async transaction(callback) {
      const tx = {
        select(selection) {
          return {from(table) {
            return {where(terms) {
              const matchingRecords = source(table).filter(item => ticketIdOf(terms) === undefined || item.id === ticketIdOf(terms));
              const matching = project(table, selection, matchingRecords);
              const result = {orderBy:() => ({limit:async() => matching}), for:() => Promise.resolve(matching)};
              return Object.assign(Promise.resolve(matching), result);
            }};
          }};
        },
        update() {
          return {set(patch) {
            return {where(terms) {
              const revision = includesRevision(terms);
              if (revision !== undefined) {
                const current = state.rows[0].deliveryRevision;
                const expected = revision.match(/=\s*(\d+)/)?.[1];
                if (String(current) !== expected) return Promise.resolve([]);
              }
              Object.assign(state.rows[0], patch);
              return Promise.resolve([{id:state.rows[0].id}]);
            }};
          }};
        },
        insert(table) {
          return {values:async value => {
            if (table?.kind === 'record') state.records.push(structuredClone(value));
          }};
        },
      };
      return callback(tx);
    },
  };
  return {db, state};
}

async function run(name, callback) {
  await callback(assert);
  console.log('ok - ' + name);
}

(async() => {
await run('assist tasks show pending or completed based on the assistant own saved hours', async() => {
  const first = row();
  const pending = await completedAssistTickets(database().db, [first], actor);
  assert.deepEqual(mobileTasks(first, actor, pending.has(first.id)), [{
    id:'debugging', label:'协助调试任务', complete:false, progress:'待完成',
  }]);
  const saved = {ticketId:ticketId, staffId:actor, procedureName:'协助调试执行工时', executionPayload:{assistWorkHours:{date:'2026-12-17', startTime:'09:00', endTime:'10:30'}}};
  const second = row();
  const completed = await completedAssistTickets(database([saved]).db, [second], actor);
  assert.deepEqual(mobileTasks(second, actor, completed.has(second.id)), [{
    id:'debugging', label:'协助调试任务', complete:true, progress:'已完成',
  }]);
});

async function saveHours(data) {
  const environment = database();
  const response = await saveAssistWork(environment.db, ticketId, actor, 'assistant-user', {
    startAt:'2026-12-17T09:00', endAt:'2026-12-17T10:30', revision:3, requestId:'bd000000-0000-4000-8000-000000000004',
    ...data,
  }, async() => 'R-001');
  return {environment, response};
}

await run('assist hours require the assigned assistant and persist one normalized record', async() => {
  await assert.rejects(getAssistWork(database().db, {...row(), deliveryFields:readDeliveryFieldValues({debugStaffId:worker})}, actor), /仅本单指定/);
  await assert.rejects(saveAssistWork(database().db, ticketId, worker, 'worker-user', {
    startAt:'2026-12-17T09:00', endAt:'2026-12-17T10:30', revision:3, requestId:'bd000000-0000-4000-8000-000000000005',
  }, async() => 'R-001'), /仅本单指定/);
  await assert.rejects(saveHours({endAt:'2026-12-17T09:00'}), /结束时间/);
  await assert.rejects(saveHours({date:'2026-12-17', startTime:'09:00', endTime:'10:30', startAt:undefined, endAt:undefined}), /有效时间|Unrecognized|invalid/i);
  const {environment} = await saveHours();
  assert.equal(environment.state.rows[0].deliveryRevision, 4);
  assert.equal(environment.state.records.length, 1);
  const record = environment.state.records[0];
  assert.equal(record.procedureName, '协助调试执行工时');
  assert.equal(record.workMinutes, 90);
  assert.deepEqual(record.executionPayload.assistWorkHours, {startAt:'2026-12-17T09:00', endAt:'2026-12-17T10:30'});
  const document = await getAssistWork(environment.db, environment.state.rows[0], actor);
  assert.equal(document.revision, 4);
  assert.deepEqual(document.value, {startAt:'2026-12-17T09:00', endAt:'2026-12-17T10:30'});
});

await run('assist hours support overnight spans and still read legacy same-day values', async() => {
  const {environment} = await saveHours({startAt:'2026-12-17T22:00', endAt:'2026-12-18T02:00'});
  const record = environment.state.records[0];
  assert.equal(record.workMinutes, 240);
  assert.equal(record.executionPayload.hours, 4);
  const document = await getAssistWork(environment.db, environment.state.rows[0], actor);
  assert.deepEqual(document.value, {startAt:'2026-12-17T22:00', endAt:'2026-12-18T02:00'});
  const legacy = {ticketId, staffId:actor, procedureName:'协助调试执行工时', executionPayload:{assistWorkHours:{date:'2026-12-16', startTime:'08:00', endTime:'09:30'}}};
  const legacyDocument = await getAssistWork(database([legacy]).db, row(), actor);
  assert.deepEqual(legacyDocument.value, {date:'2026-12-16', startTime:'08:00', endTime:'09:30'});
});

const assistRecord = (executionPayload, overrides = {}) => ({
  id:'record', deliveryNode:'debugging', executionPayload, staffName:'协助人员', happenedAt:'2026-12-17T01:00:00.000Z', workMinutes:90,
  procedureName:'协助调试执行工时', actionName:'填写协助执行工时', ...overrides,
});
const {isAssistWorkRecord, readAssistWorkRecord} = load(root + '/client/src/delivery/legacy/pages/ticket-detail/DebugAssistWork.tsx');

await run('PC debugging grouping separates main and assist work records', () => {
  const assist = assistRecord({assistWorkHours:{date:'2026-12-17', startTime:'09:00', endTime:'10:30'}});
  const legacy = assistRecord({assistHours:{requestId:'bd000000-0000-4000-8000-000000000006', revision:2, hours:2, note:'', staffId:actor, userId:'assistant-user', name:'协助人员', registeredAt:'2026-12-17T01:00:00.000Z'}}, {procedureName:'调试执行快照', actionName:'登记协助工时'});
  const main = assistRecord({debugging:{}}, {procedureName:'调试执行快照', actionName:'保存调试草稿'});
  assert.equal(isAssistWorkRecord(assist), true);
  assert.equal(isAssistWorkRecord(legacy), true);
  assert.equal(isAssistWorkRecord(main), false);
  assert.deepEqual(readAssistWorkRecord(assist), {
    date:'2026-12-17', startTime:'09:00', endTime:'10:30', staffName:'协助人员', happenedAt:assist.happenedAt, hours:90, spanText:'2026-12-17 09:00—10:30',
  });
  const span = assistRecord({assistWorkHours:{startAt:'2026-12-17T22:00', endAt:'2026-12-18T02:00'}}, {workMinutes:240});
  assert.deepEqual(readAssistWorkRecord(span), {
    startAt:'2026-12-17T22:00', endAt:'2026-12-18T02:00', staffName:'协助人员', happenedAt:span.happenedAt, hours:240, spanText:'2026-12-17 22:00—2026-12-18 02:00',
  });
});
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

