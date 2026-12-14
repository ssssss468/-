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
  });
});
