const test = require('node:test');
const assert = require('node:assert/strict');
const { WorkDirectory } = require('../dist/server/modules/work-orders/work-directory');
const { WorkOrdersService } = require('../dist/server/modules/work-orders/work-orders.service');
const { WorkStore } = require('../dist/server/modules/work-orders/work-store');
const { ReadCache } = require('../dist/server/modules/service-center/read-cache');

test('reuse projects only for the authenticated request identity', async () => {
  const directory = new WorkDirectory({});
  let calls = 0;
  directory.resolveProjects = async () => ++calls === 1 ? [{ id: 'p', name: 'P' }] : [];
  const identity = { id: 'u', excludeDemoProjects: true };
  assert.equal((await directory.projects(identity)).length, 1);
  assert.equal(await directory.canReport(identity, 'p'), true);
  assert.equal(await directory.canReport(identity, 'q'), false);
  assert.equal((await directory.projects({ ...identity })).length, 0);
  assert.equal(calls, 2);
});

test('slow projection only blocks actions for its own order', async () => {
  const service = new WorkOrdersService({}, {});
  let release;
  const block = new Promise(resolve => { release = resolve; });
  const first = service.serial('first', () => block);
  let ran = false;
  const second = service.serial('first', () => { ran = true; });
  await service.serial('other', async () => {});
  assert.equal(ran, false);
  release();
  await Promise.all([first, second]);
  assert.equal(ran, true);
});

test('native projection persists the Base link before task writes and leaves failures pending', async () => {
  const store = new WorkStore();
  const ticket = { id: 'id', tasks: [], history: [], customerPhotos: [], photos: [], status: 'unassigned' };
  const saved = [];
  const runtime = { save: async (row, pending = true) => saved.push([row.rowId, pending]) };
  store.put = async () => 'recTest';
  await store.flush(ticket, runtime);
  assert.deepEqual(saved, [['recTest', true], ['recTest', false]]);
  store.put = async () => { throw Error('offline'); };
  await assert.rejects(store.flush(ticket, runtime), /offline/);
  assert.equal(saved.length, 2);
});

test('concurrent archive misses share one loader and failed loads are retriable', async () => {
  const reads = new ReadCache({ execute: async () => [] });
  let count = 0;
  const load = async () => { count++; return 42; };
  assert.deepEqual(await Promise.all([reads.read(['k'], 60, load), reads.read(['k'], 60, load)]), [42, 42]);
  assert.equal(count, 1);
  await assert.rejects(reads.read(['k'], 60, async () => { throw Error('offline'); }));
  assert.equal(await reads.read(['k'], 60, load), 42);
});

test('employee detail uses the same private repository as creation while enforcing staff ownership', async () => {
  const { AsyncLocalStorage } = require('node:async_hooks');
  const identity = new AsyncLocalStorage();
  const actor = { id: 'employee-a', name: 'A' };
  const order = {
    id: 'ticket-test', projectId: 'p', customerId: 'customer', status: 'waiting',
    tasks: [{ id: 't', assignee: actor, status: 'waiting' }],
    history: [], photos: [], customerPhotos: [], timeline: [],
  };
  const store = new WorkStore({
    execute: () => ({ then: resolve => resolve(identity.getStore() ? [] :
      [{ body: JSON.stringify(order), revision: 1 }]) }),
  });
  store.ensure = () => {};
  const orders = new WorkOrdersService(store, {});
  await identity.run(actor.id, async () => {
    const detail = await orders.detail(order.id, actor);
    assert.equal(detail.id, order.id);
    assert.equal(detail.canAccept, true);
    assert.equal(identity.getStore(), actor.id);
    await assert.rejects(orders.detail(order.id, { id: 'employee-b' }), { status: 404 });
    await assert.rejects(orders.customerDetail(order.id, { id: 'other-customer' }), { status: 404 });
    assert.equal(order.tasks[0].status, 'waiting');
    order.status = 'closed';
    order.tasks[0].status = 'completed';
    assert.equal((await orders.detail(order.id, actor)).rating, undefined);
    const previous = { id: 'previous-handler', name: 'B' };
    order.tasks.unshift({ id: 'previous-task', assignee: previous, status: 'transferred', acceptedAt: '2026-12-18T02:00:00Z' });
    order.rating = { score: 4, comment: '客户反馈', resolved: false, scores: { attitude: 5, technical: 4, timeliness: 3, clarity: 4 } };
    assert.deepEqual((await orders.detail(order.id, actor)).rating, order.rating);
    assert.deepEqual((await orders.detail(order.id, previous)).rating, order.rating);
    await assert.rejects(orders.detail(order.id, { id: 'unrelated-employee' }), { status: 404 });
    order.rating = { score: 5, comment: '旧版评价' };
    assert.deepEqual((await orders.detail(order.id, actor)).rating, order.rating);
  });
});

test('targeted H5 report authorization reads live relation and dispatch data on each request', async () => {
  const { CustomerAccess } = require('../dist/server/modules/work-orders/customer-access');
  const { createHmac } = require('node:crypto');
  const previous = { ...process.env };
  process.env.AISERVICE_WORK_MODE = 'production';
  process.env.AISERVICE_CUSTOMER_SESSION_SECRET = 'local-regression-fixture-signing-key-only';
  process.env.NODE_ENV = 'production';
  try {
    const phone = '13800138000';
    const data = Buffer.from(JSON.stringify({ id: 'recContact', phone, aud: 'bridge', expiry: Date.now() + 60_000 })).toString('base64url');
    const signed = data + '.' + createHmac('sha256', process.env.AISERVICE_CUSTOMER_SESSION_SECRET).update(data).digest('base64url');
    const project = { record_id: 'recProject', fields: { 项目名称: '演示项目', 所属服务网格: [{ id: 'recGrid' }], 接单责任归属: '我方网格负责' } };
    let owner = 'recOwnerA', valid = true, contactStatus = '有效', relationDate;
    let projectReads = 0;
    const base = {
      search: async (key, fields, filter) => {
        if (key === 'contacts') return { items: [{ record_id: 'recContact', fields: { 姓名: '演示联系人', 电话: phone, 状态: contactStatus } }] };
        assert.equal(key, 'contactRelations');
        const projectFilter = filter.conditions.find(condition => condition.field_name === '所属项目');
        if (projectFilter && projectFilter.value[0] !== project.record_id) return { items: [] };
        return { items: [{
          fields: { 联系人: [{ id: 'recContact' }], 所属项目: [{ id: project.record_id }],
            允许提单: valid, 关系确认状态: '有效', 结束日期: relationDate },
        }] };
      },
      get: async (key, id) => {
        assert.equal(key, 'projects');
        projectReads++;
        return id === project.record_id ? project : undefined;
      },
      batchGet: async (key, ids) => {
        if (!ids.length) return [];
        if (key === 'projects') return [project];
        if (key === 'grids') return [{ record_id: 'recGrid', fields: { 状态: '有效', 网格负责人: [{ id: owner }] } }];
        assert.equal(key, 'staff');
        return ids.map(id => ({ record_id: id, fields: { 姓名: id, 状态: '在岗', 妙搭用户ID: id, 飞书OpenID: id } }));
      },
    };
    const directory = new WorkDirectory(base);
    const access = new CustomerAccess(directory, {}, { list: async () => [] }, { projects: async () => [] });
    const resolve = () => access.fromSession(signed, 'bridge', project.record_id);
    let identity = await resolve();
    assert.equal(await directory.canReport(identity, project.record_id), true);
    assert.equal((await directory.project(project.record_id, true, identity)).owner.id, 'recOwnerA');
    assert.equal(projectReads, 1);
    owner = 'recOwnerB';
    identity = await resolve();
    assert.equal((await directory.project(project.record_id, true, identity)).owner.id, 'recOwnerB');
    identity = await access.fromSession(signed, 'bridge', 'recOther');
    assert.equal(await directory.canReport(identity, 'recOther'), false);
    valid = false;
    await assert.rejects(resolve(), { status: 401 });
    valid = true;
    relationDate = '2000-01-01';
    await assert.rejects(resolve(), { status: 401 });
    relationDate = undefined;
    contactStatus = '停用';
    await assert.rejects(resolve(), { status: 401 });
  } finally {
    for (const key of ['AISERVICE_WORK_MODE', 'AISERVICE_CUSTOMER_SESSION_SECRET', 'NODE_ENV']) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test('employee detail overlaps the native lookup with auth and keeps auth errors private', async () => {
  let lookupStarted = false;
  const store = { get: async () => { lookupStarted = true; return undefined; } };
  const orders = new WorkOrdersService(store, {});
  const forbidden = Object.assign(Error('employee revoked'), { status: 403 });
  const actor = Promise.resolve().then(() => {
    assert.equal(lookupStarted, true);
    throw forbidden;
  });
  await assert.rejects(orders.detail('fixture-id', actor), forbidden);
});

test('H5 can load first tickets with the live session or verified login and fall back safely', async () => {
  const { CustomerPilotBridge } = require('../dist/server/modules/work-orders/customer-pilot-bridge.controller');
  const previous = { work: process.env.AISERVICE_WORK_MODE, sms: process.env.AISERVICE_CUSTOMER_SMS_PILOT };
  process.env.AISERVICE_WORK_MODE = 'production';
  process.env.AISERVICE_CUSTOMER_SMS_PILOT = 'true';
  const response = { setHeader: () => {} };
  const identity = { id: 'recContact', name: '演示客户' };
  const profile = { contactName: identity.name };
  const ticket = { id: 'fixture-report' };
  const session = 'fixture-session';
  let allowed = true;
  let available = true;
  let calls = 0;
  let authReads = 0;
  const authorize = async () => {
    authReads++;
    if (!allowed) throw Object.assign(Error('permission revoked'), { status: 401 });
    return identity;
  };
  const bridge = new CustomerPilotBridge({
    customerList: async actor => {
      assert.strictEqual(actor, identity);
      calls++;
      if (!available) throw Error('temporary native read failure');
      return [ticket];
    },
  }, {
    verifyCustomer: async () => ({ customer: await authorize(), profile, session }),
    verify: async () => ({ profile, session }),
    fromSession: authorize,
    profile: () => profile,
  });
  try {
    assert.deepEqual(await bridge.handle({ operation: 'profile', session }, response), profile);
    assert.equal(calls, 0);
    assert.deepEqual(await bridge.handle({ operation: 'profile', session, includeTickets: true }, response),
      { ...profile, initialTickets: [ticket] });
    assert.equal(authReads, 2);
    assert.equal(calls, 1);
    assert.deepEqual(await bridge.handle({ operation: 'login', code: '123456', includeTickets: true }, response),
      { session, profile: { ...profile, initialTickets: [ticket] } });
    assert.equal(calls, 2);
    allowed = false;
    await assert.rejects(bridge.handle({ operation: 'profile', session, includeTickets: true }, response), { status: 401 });
    await assert.rejects(bridge.handle({ operation: 'login', code: '123456', includeTickets: true }, response), { status: 401 });
    assert.equal(calls, 2);
    allowed = true;
    available = false;
    assert.deepEqual(await bridge.handle({ operation: 'profile', session, includeTickets: true }, response), profile);
  } finally {
    if (previous.work === undefined) delete process.env.AISERVICE_WORK_MODE;
    else process.env.AISERVICE_WORK_MODE = previous.work;
    if (previous.sms === undefined) delete process.env.AISERVICE_CUSTOMER_SMS_PILOT;
    else process.env.AISERVICE_CUSTOMER_SMS_PILOT = previous.sms;
  }
});
