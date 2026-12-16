const test = require('node:test');
const assert = require('node:assert/strict');
const {
  NUMBER_FIELD, SYSTEM_FIELD, inferSoftwareSystem, collectSnapshot, buildPlan,
  validatePlan, executePlan, restorePlan,
} = require('../scripts/subsystem-history/core.cjs');
const { SOURCE, createAdapter } = require('../scripts/subsystem-history/adapter.cjs');
const { argumentsFrom } = require('../scripts/subsystem-history.cjs');

const clone = value => structuredClone(value);
const FIXED = () => '2026-12-16T12:00:00.000Z';
const row = (id, fields = {}) => ({
  record_id: id,
  fields: {
    '业务系统名称': '历史名称', '所属项目': ['recProject'], '软件类型': 'ACMS',
    '解决方案标签': ['出入口'], '业务系统parkcode': 'PARK-ORIGINAL',
    '授权有效期': 1800000000000, '演示数据': false, '备注': '保留',
    ...fields,
  },
});
async function planFor(rows) {
  const snapshot = await collectSnapshot({
    listPage: async () => ({ items: clone(rows), hasMore: false, total: rows.length }),
  }, SOURCE, FIXED);
  return buildPlan(snapshot, FIXED);
}
function fixture(rows, options = {}) {
  const data = new Map(rows.map(item => [item.record_id, clone(item)]));
  const reservations = new Map(), calls = { reads: 0, allocations: 0, writes: 0, batches: 0 };
  let sequence = 0;
  const reserve = async request => {
    if (!reservations.has(request.recordId)) {
      sequence++;
      reservations.set(request.recordId, 'SYS-202612-' + String(sequence).padStart(6, '0'));
      calls.allocations++;
    }
    if (options.afterReserve) options.afterReserve(data, request);
    return reservations.get(request.recordId);
  };
  const patch = async (id, fields) => {
    calls.writes++;
    if (options.failBeforeWrite) throw Error('isolated network failure');
    Object.assign(data.get(id).fields, fields);
    if (options.afterWrite) options.afterWrite(data, id);
    if (options.failAfterWrite) throw Error('response lost after commit');
  };
  const get = async id => {
    calls.reads++;
    if (options.failReadAfterWrite && calls.writes) throw Error('readback unavailable');
    return clone(data.get(id));
  };
  const adapter = {
    getRecord: get,
    reserveNumber: reserve,
    patchRecord: patch,
  };
  if (options.batched) {
    adapter.getRecords = async ids => Promise.all(ids.map(get));
    adapter.reserveNumbers = async requests => new Map(await Promise.all(requests.map(async request => [request.recordId, await reserve(request)])));
    adapter.patchRecords = async writes => {
      calls.batches++;
      for (const write of writes) await patch(write.recordId, write.fields);
    };
  }
  return { adapter, data, calls, reservations };
}

test('full pagination records page counts, terminal cursor and unique IDs without writes', async () => {
  const calls = [];
  const snapshot = await collectSnapshot({
    listPage: async cursor => {
      calls.push(cursor);
      return cursor ? { items: [row('recB')], total: 2, hasMore: false } :
        { items: [row('recA')], total: 2, hasMore: true, nextCursor: 'next' };
    },
  }, SOURCE, FIXED);
  assert.deepEqual(calls, [undefined, 'next']);
  assert.equal(snapshot.total, 2);
  assert.equal(snapshot.uniqueRecordIds, 2);
  assert.deepEqual(snapshot.pageCounts, [1, 1]);
  assert.equal(snapshot.complete, true);
});

test('pagination duplicates, missing/repeated tokens, changing totals and incomplete results reject', async () => {
  await assert.rejects(collectSnapshot({ listPage: async cursor => ({
    items: [row('recA')], total: 2, hasMore: !cursor, nextCursor: 'next',
  }) }, SOURCE), /重复原标识/);
  await assert.rejects(collectSnapshot({ listPage: async () => ({
    items: [row('recA')], total: 2, hasMore: true,
  }) }, SOURCE), /游标/);
  await assert.rejects(collectSnapshot({ listPage: async cursor => ({
    items: [row(cursor ? 'recB' : 'recA')], total: cursor ? 3 : 2, hasMore: !cursor, nextCursor: 'next',
  }) }, SOURCE), /总数变化/);
  await assert.rejects(collectSnapshot({ listPage: async () => ({
    items: [row('recA')], total: 2, hasMore: false,
  }) }, SOURCE), /数量与上游/);
});

test('software aliases are explicit, unknown and ambiguous names remain unmapped', () => {
  assert.equal(inferSoftwareSystem('MQTT / 嵌入式'), '停车收费系统');
  assert.equal(inferSoftwareSystem('门禁系统'), '人行门禁系统');
  assert.equal(inferSoftwareSystem('城市诱导系统'), '路边停车系统');
  assert.equal(inferSoftwareSystem('SDK 对接三方系统'), '停车收费系统');
  assert.equal(inferSoftwareSystem('PGS-SCS'), '车位引导系统');
  for (const value of ['', '其他', '慧泽云', 'not-known']) assert.equal(inferSoftwareSystem(value), null);
});

test('preview preserves duplicate project/software rows, original values and multi-solutions', async () => {
  const original = [row('recA'), row('recB', { '解决方案标签': ['出入口', '车位引导'] })];
  const plan = await planFor(original);
  assert.equal(plan.summary.ready, 2);
  assert.equal(plan.summary.historicalMultipleSolutions, 1);
  assert.deepEqual(plan.entries.map(entry => entry.before), original);
  assert.ok(plan.entries.every(entry => entry.allocateNumber && !Object.hasOwn(entry.patch, NUMBER_FIELD)));
  assert.ok(plan.entries.every(entry => Object.keys(entry.patch).join() === SYSTEM_FIELD));
});

test('unknown software, missing/multiple project, conflicting classification and malformed/duplicate numbers are exceptions', async () => {
  const plan = await planFor([
    row('recA', { '软件类型': '' }), row('recB', { '软件类型': '慧泽云' }),
    row('recC', { '所属项目': [] }), row('recD', { '所属项目': ['recP1', 'recP2'] }),
    row('recE', { '软件系统': '人行门禁系统' }), row('recF', { '子系统编号': 'BAD' }),
    row('recG', { '子系统编号': 'SYS-202612-000009' }), row('recH', { '子系统编号': 'SYS-202612-000009' }),
  ]);
  assert.equal(plan.summary.exception, 8);
  const f = fixture(plan.entries.map(entry => entry.before));
  const journal = await executePlan(f.adapter, plan);
  assert.equal(journal.summary.exception, 8);
  assert.equal(f.calls.allocations, 0);
  assert.equal(f.calls.writes, 0);
});

test('tampered plan content rejects before data operations', async () => {
  const plan = await planFor([row('recA')]);
  plan.entries[0].patch['备注'] = 'overwrite';
  assert.throws(() => validatePlan(plan), /计划内容已改变/);
  await assert.rejects(executePlan({}, plan), /计划内容已改变/);
});

test('execute reserves shared numbers and changes only the two permitted fields', async () => {
  const original = [row('recA'), row('recB')], plan = await planFor(original), f = fixture(original);
  const journal = await executePlan(f.adapter, plan, { now: FIXED });
  assert.equal(journal.summary.written, 2);
  assert.equal(f.calls.allocations, 2);
  assert.notEqual(f.data.get('recA').fields[NUMBER_FIELD], f.data.get('recB').fields[NUMBER_FIELD]);
  for (const item of original) {
    const after = clone(f.data.get(item.record_id));
    assert.equal(after.fields[SYSTEM_FIELD], '停车收费系统');
    delete after.fields[SYSTEM_FIELD]; delete after.fields[NUMBER_FIELD];
    assert.deepEqual(after, item);
  }
});

test('checkpoint resumes after committed response loss without reallocation or rewriting', async () => {
  const original = [row('recA')], plan = await planFor(original), f = fixture(original, { failAfterWrite: true });
  const journal = await executePlan(f.adapter, plan);
  assert.equal(journal.summary.recovered, 1);
  const again = await executePlan(f.adapter, plan, { journal });
  assert.equal(again.summary.recovered, 1);
  assert.equal(f.calls.allocations, 1);
  assert.equal(f.calls.writes, 1);
});

test('failure before commit is retryable and uses the persisted same reservation', async () => {
  const original = [row('recA')], plan = await planFor(original);
  const config = { failBeforeWrite: true }, f = fixture(original, config);
  const journal = await executePlan(f.adapter, plan);
  assert.equal(journal.summary.retryable, 1);
  config.failBeforeWrite = false;
  const resumed = await executePlan(f.adapter, plan, { journal });
  assert.equal(resumed.summary.written, 1);
  assert.equal(f.calls.allocations, 1);
});

test('unavailable readback stops before later records and preserves uncertainty', async () => {
  const original = [row('recA'), row('recB')], plan = await planFor(original), f = fixture(original, { failReadAfterWrite: true });
  const journal = await executePlan(f.adapter, plan);
  assert.equal(journal.summary.uncertain, 1);
  assert.equal(f.calls.writes, 1);
  assert.equal(f.data.get('recB').fields[NUMBER_FIELD], undefined);
});

test('latest data and a concurrent change during allocation are never overwritten', async () => {
  const original = [row('recA'), row('recB')], plan = await planFor(original), f = fixture(original, {
    afterReserve: data => { data.get('recB').fields['备注'] = 'newer'; },
  });
  f.data.get('recA').fields['业务系统parkcode'] = 'new-approval';
  const journal = await executePlan(f.adapter, plan);
  assert.equal(journal.summary.conflict, 2);
  assert.equal(f.calls.writes, 0);
  assert.equal(f.data.get('recA').fields['业务系统parkcode'], 'new-approval');
});

test('targeted restore only undoes this run and rejects later user changes', async () => {
  const original = [row('recA'), row('recB')], plan = await planFor(original), f = fixture(original);
  const journal = await executePlan(f.adapter, plan);
  f.data.get('recB').fields['备注'] = 'later update';
  const restored = await restorePlan(f.adapter, plan, journal);
  assert.equal(restored.records.recA.status, 'restored');
  assert.equal(f.data.get('recA').fields[NUMBER_FIELD], '');
  assert.equal(f.data.get('recA').fields[SYSTEM_FIELD], '');
  assert.equal(restored.records.recB.restore.status, 'conflict');
  assert.equal(f.data.get('recB').fields['备注'], 'later update');
  assert.match(f.data.get('recB').fields[NUMBER_FIELD], /^SYS-/);
});

test('an already numbered and classified row is unchanged, no reservation is made', async () => {
  const original = [row('recA', { '子系统编号': 'SYS-202612-000077', '软件系统': '停车收费系统' })];
  const plan = await planFor(original), f = fixture(original);
  const journal = await executePlan(f.adapter, plan);
  assert.equal(journal.summary.unchanged, 1);
  assert.equal(f.calls.allocations, 0);
  assert.equal(f.calls.writes, 0);
});

test('restore recovers a committed update whose transport response was lost', async () => {
  const original = [row('recA')], plan = await planFor(original);
  const config = {}, f = fixture(original, config);
  const journal = await executePlan(f.adapter, plan);
  config.failAfterWrite = true;
  const restored = await restorePlan(f.adapter, plan, journal);
  assert.equal(restored.records.recA.status, 'restored');
  assert.equal(restored.records.recA.restore.recovered, true);
  assert.equal(f.data.get('recA').fields[NUMBER_FIELD], '');
});

test('batch execution uses a shared reservation batch, preserves old fields and is idempotent', async () => {
  const original = Array.from({ length: 205 }, (_, i) => row('rec' + i));
  const plan = await planFor(original), f = fixture(original, { batched: true });
  const checkpoints = [], progress = [];
  const journal = await executePlan(f.adapter, plan, {
    saveJournal: async state => checkpoints.push(clone(state)),
    onBatch: async state => progress.push(state),
  });
  assert.equal(journal.summary.written, 205);
  assert.equal(f.calls.batches, 3);
  assert.equal(progress.length, 3);
  assert.equal(new Set([...f.data.values()].map(item => item.fields[NUMBER_FIELD])).size, 205);
  assert.ok(checkpoints.some(state => Object.values(state.records).some(item => item.status === 'pending-write')));
  await executePlan(f.adapter, plan, { journal });
  assert.equal(f.calls.writes, 205);
  assert.equal(f.calls.allocations, 205);
});

test('partial batch commit is recovered by each readback and unfinished rows can resume', async () => {
  const original = [row('recA'), row('recB')], plan = await planFor(original), f = fixture(original, { batched: true });
  const originalBatch = f.adapter.patchRecords;
  f.adapter.patchRecords = async writes => {
    await originalBatch(writes.slice(0, 1));
    throw Error('partial transport failure');
  };
  const journal = await executePlan(f.adapter, plan);
  assert.equal(journal.summary.recovered, 1);
  assert.equal(journal.summary.retryable, 1);
  f.adapter.patchRecords = originalBatch;
  const resumed = await executePlan(f.adapter, plan, { journal });
  assert.equal(resumed.summary.written, 1);
  assert.equal(resumed.summary.recovered, 1);
  assert.equal(f.calls.allocations, 2);
});

test('SDK adapter keeps preview read-only', async () => {
  const calls = [], fake = {
    bitable: {
      appTableField: { list: async () => ({ code: 0, data: { items: [
        { field_name: NUMBER_FIELD, type: 1 }, { field_name: SYSTEM_FIELD, type: 3 },
      ] } }) },
      appTableRecord: { batchGet: async request => {
        calls.push(request);
        return { code: 0, data: { records: [row('recA')] } };
      } },
    },
  };
  const readonly = createAdapter({ client: fake, envFile: '__no_env__' });
  await assert.rejects(readonly.reserveNumber({ recordId: 'recA' }), /禁止预留/);
  await assert.rejects(readonly.patchRecords([{ recordId: 'recA', fields: {} }]), /禁止写入/);
  assert.equal(calls.length, 0);
});

test('SDK adapter posts batch reservations through the authenticated application route', async () => {
  const http = require('node:http');
  const requests = [];
  const server = http.createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    requests.push({ url: request.url, method: request.method, cookie: request.headers.cookie, body: JSON.parse(body) });
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ numbers: { recA: 'SYS-202612-000123', recB: 'SYS-202612-000124' } }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const adapter = createAdapter({
      client: {}, envFile: '__no_env__', allowWrites: true,
      appRoot: 'http://127.0.0.1:' + server.address().port,
      headers: { cookie: 'session=isolated', 'content-type': 'application/json', 'x-suda-csrf-token': 'isolated' },
    });
    const numbers = await adapter.reserveNumbers([{ recordId: 'recA' }, { recordId: 'recB' }]);
    assert.equal(numbers.get('recA'), 'SYS-202612-000123');
    assert.deepEqual(requests, [{
      url: '/api/delivery-migrated/subsystem-management/history/reservations',
      method: 'POST', cookie: 'session=isolated', body: { recordIds: ['recA', 'recB'] },
    }]);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('SDK batch patch refuses original-field conflicts and sends only permitted deltas', async () => {
  const stored = row('recA'), updates = [];
  const fake = { bitable: {
    appTableField: { list: async () => ({ code: 0, data: { items: [
      { field_name: NUMBER_FIELD, type: 1 }, { field_name: SYSTEM_FIELD, type: 3 },
    ] } }) },
    appTableRecord: {
      batchGet: async () => ({ code: 0, data: { records: [clone(stored)] } }),
      batchUpdate: async request => { updates.push(request); return { code: 0, data: { records: [] } }; },
    },
  } };
  const adapter = createAdapter({ client: fake, envFile: '__no_env__', allowWrites: true });
  await adapter.patchRecords([{ recordId: 'recA', fields: { [SYSTEM_FIELD]: '停车收费系统' }, expected: clone(stored) }]);
  assert.deepEqual(updates[0].data.records, [{
    record_id: 'recA', fields: { [SYSTEM_FIELD]: '停车收费系统' },
  }]);
  const stale = clone(stored);
  stored.fields['业务系统parkcode'] = 'newly-approved';
  await assert.rejects(adapter.patchRecords([{
    recordId: 'recA', fields: { [SYSTEM_FIELD]: '停车收费系统' }, expected: stale,
  }]), /原值变化/);
  await assert.rejects(adapter.patchRecords([{
    recordId: 'recA', fields: { '业务系统名称': 'not-allowed' }, expected: clone(stored),
  }]), /范围外/);
  assert.equal(updates.length, 1);
});

test('CLI rejects ambiguous commands or malformed flags before any data access', () => {
  assert.throws(() => argumentsFrom(['delete']), /用法/);
  assert.throws(() => argumentsFrom(['apply', '--plan']), /参数格式/);
  assert.deepEqual(argumentsFrom(['preview', '--out-dir=local']), { command: 'preview', 'out-dir': 'local' });
});

test('batch allocation failure retains its diagnostic and resumes with the same record keys',async()=>{
 const original=[row('recA'),row('recB')],plan=await planFor(original),f=fixture(original,{batched:true});
 const reserve=f.adapter.reserveNumbers;f.adapter.reserveNumbers=async()=>{throw Error('upstream reservation unavailable');};
 const journal=await executePlan(f.adapter,plan);assert.equal(journal.summary['allocation-failed'],2);assert.equal(journal.records.recA.error,'upstream reservation unavailable');assert.equal(f.calls.writes,0);
 f.adapter.reserveNumbers=reserve;const resumed=await executePlan(f.adapter,plan,{journal});assert.equal(resumed.summary.written,2);assert.equal(f.calls.allocations,2);
});

test('checkpoint replacement retries a brief Windows file lock without losing the previous file',()=>{
 const fs=require('fs'),os=require('os'),path=require('path'),{writeJson}=require('../scripts/subsystem-history.cjs');
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'subsystem-journal-'));const file=path.join(directory,'journal.json');
 writeJson(file,{value:1});const rename=fs.renameSync;let attempts=0;
 try{fs.renameSync=(from,to)=>{if(to===file&&attempts++===0){const error=Error('brief file lock');error.code='EPERM';throw error;}return rename(from,to);};writeJson(file,{value:2});assert.equal(attempts,2);assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),{value:2});assert.equal(fs.existsSync(file+'.pending'),false);}
 finally{fs.renameSync=rename;if(fs.existsSync(file))fs.unlinkSync(file);if(fs.existsSync(file+'.pending'))fs.unlinkSync(file+'.pending');fs.rmdirSync(directory);}
});
