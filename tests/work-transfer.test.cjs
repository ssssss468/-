require('reflect-metadata');
const assert = require('node:assert/strict');
const test = require('node:test');
const { createHmac } = require('node:crypto');
const { WorkOrdersService } = require('../dist/server/modules/work-orders/work-orders.service.js');
const { WorkStore } = require('../dist/server/modules/work-orders/work-store.js');
const { transferMessage } = require('../dist/server/modules/work-orders/work-order.model.js');
const { recordExternalDispatch } = require('../dist/server/modules/work-orders/external-dispatch.js');

const sender = { id: 'recSender', name: '接单员', providerId: 'recProvider' };
const receiver = { id: 'recReceiver', name: '上门人员', openId: 'ou_receiver', providerId: 'recProvider' };
const at = '2026-12-08T08:00:00.000Z';

function acceptedOrder() {
  return {
    id: 'order1', rowId: 'recOrder', number: 'AS-TEST', status: 'working', mode: 'onsite',
    tasks: [{ id: 'old-task', assignee: sender, status: 'accepted', stage: 'visit', assignedAt: at, acceptedAt: at }],
    history: [], timeline: [], photos: [], customerPhotos: [],
  };
}

test('客户可提交未解决和四项星级，旧单项评价仍可读取与提交', async () => {
  const customer = { id: 'customer-1' };
  const order = { ...acceptedOrder(), status: 'closed', customerId: customer.id };
  const service = new WorkOrdersService({ get: async () => order, save: async () => {}, sync: async () => {} }, {});
  const scores = { attitude: 5, technical: 4, timeliness: 3, clarity: 2 };
  await assert.rejects(service.rate(order.id, { id: 'other' }, { resolved: false, scores }), /工单不存在/);
  await assert.rejects(service.rate(order.id, customer, { resolved: false, scores: { ...scores, clarity: 0 } }), /四项/);
  await assert.rejects(service.rate(order.id, customer, { scores }), /是否已解决/);
  const rated = await service.rate(order.id, customer, { resolved: false, scores, comment: ' 待跟进 ' });
  assert.equal(rated.status, 'completed');
  assert.deepEqual(rated.rating, { resolved: false, scores, comment: '待跟进', score: 4, ratedAt: rated.rating.ratedAt });
  assert.ok(Date.parse(rated.rating.ratedAt));
  assert.deepEqual((await service.rate(order.id, customer, { resolved: true, scores })).rating, rated.rating);
  order.rating = undefined;
  assert.equal((await service.rate(order.id, customer, { score: 5 })).rating.score, 5);
  assert.equal(order.rating.scores, undefined);
});

test('接单先保存工单，卡片按钮随后从待接单变为已接单并保留链接', async (t) => {
  const order = { ...acceptedOrder(), status: 'waiting', projectName: '演示项目' };
  const task = order.tasks[0];
  Object.assign(task, { status: 'waiting', messageId: 'om_fixture', stage: 'coordination', acceptedAt: undefined });
  const original = process.env.AISERVICE_EMPLOYEE_URL;
  process.env.AISERVICE_EMPLOYEE_URL = 'https://employee.example';
  t.after(() => { if (original === undefined) delete process.env.AISERVICE_EMPLOYEE_URL; else process.env.AISERVICE_EMPLOYEE_URL = original; });
  const store = new WorkStore();
  const service = new WorkOrdersService({ get: async () => order, save: async () => {}, sync: async () => {} }, {
    transferCandidates: async () => [], transferProviders: async () => [], externalCoordinator: async () => undefined,
  });
  const before = JSON.parse(store.assignmentContent(order, task));
  await service.action(order.id, sender, { type: 'accept' });
  assert.equal(task.acceptedCardPending, true);
  const after = JSON.parse(store.assignmentContent(order, task, true));
  assert.equal(before.header.title.content, '售后工单');
  assert.equal(before.config.update_multi, true);
  assert.equal(before.body.elements.at(-1).text.content, '待接单');
  assert.equal(after.body.elements.at(-1).text.content, '已接单');
  assert.deepEqual(before.body.elements.at(-1).behaviors, after.body.elements.at(-1).behaviors);
  const [links] = before.body.elements.at(-1).behaviors;
  const desktop = new URL(links.pc_url);
  assert.equal(desktop.origin, 'https://applink.feishu.cn');
  assert.equal(desktop.pathname, '/client/web_url/open');
  assert.equal(desktop.searchParams.get('mode'), 'window');
  assert.equal(desktop.searchParams.get('url'), links.default_url);
  assert.equal(new URL(links.ios_url).searchParams.get('url'), links.default_url);
  assert.equal(links.android_url, links.ios_url);
});

test('转派先保存新待办和留言，再尝试通知接单人', async () => {
  const order = acceptedOrder();
  const writes = [];
  const service = new WorkOrdersService({
    get: async () => order,
    save: async (ticket) => writes.push(['save', ticket.tasks.at(-1).assignee.id]),
    sendAssignment: async (ticket) => {
      assert.deepEqual(transferMessage(ticket), { from: sender.name, note: '请带备用网线' });
      writes.push(['send', ticket.tasks.at(-1).assignee.id]);
      return 'pending';
    },
    sync: async () => {},
  }, {
    transferTarget: async () => receiver,
    transferProviders: async () => [{ id: 'recProvider', name: '服务商' }],
    transferCandidates: async () => [receiver],
    externalCoordinator: async () => undefined,
  });
  const result = await service.action(order.id, sender, {
    type: 'transferVisit', providerId: 'recProvider', staffId: receiver.id, note: '请带备用网线',
  });
  assert.deepEqual(result, { transferred: true, notification: 'pending' });
  assert.deepEqual(writes, [['save', receiver.id], ['send', receiver.id]]);
  assert.equal(order.tasks[0].status, 'transferred');
  assert.equal(order.tasks[1].status, 'waiting');
  assert.equal((await service.detail(order.id, receiver)).transferMessage.note, '请带备用网线');
  assert.equal((await service.detail(order.id, sender)).transferNotification.status, 'pending');
});

test('跨服务商只能经过外派协调节点，再向指定上门人员发送新待办', async () => {
  const order = acceptedOrder();
  const coordinator = { id: 'recCoordinator', name: '协调员', providerId: sender.providerId };
  const external = { ...receiver, id: 'recExternal', providerId: 'recPartner' };
  const replacement = { ...external, id: 'recReplacement' };
  const notifications = [];
  const service = new WorkOrdersService({
    get: async () => order, save: async () => {}, sync: async () => {}, upload: async () => [],
    sendAssignment: async (ticket) => {
      notifications.push(ticket.tasks.at(-1).assignee.id);
      return 'sent';
    },
  }, {
    externalCoordinator: async () => coordinator,
    transferTarget: async (id) => [sender, receiver, external, replacement].find((person) => person.id === id),
    transferCandidates: async () => [receiver, external],
    transferProviders: async (people) => people.map((person) => ({ id: person.providerId, name: person.providerId, staff: [person] })),
  });
  const initial = await service.detail(order.id, sender);
  assert.deepEqual(initial.transferProviders.map((p) => p.id), [sender.providerId]);
  await assert.rejects(service.action(order.id, sender, {
    type: 'transferVisit', providerId: external.providerId, staffId: external.id, note: '说明',
  }), /同一服务商/);
  await assert.rejects(service.action(order.id, sender, {
    type: 'assignExternalVisit', providerId: external.providerId, staffId: external.id,
  }), /仅当前外派协调员/);
  await service.action(order.id, sender, { type: 'requestExternalVisit', note: '核对现场电源' });
  assert.equal(order.tasks.at(-1).stage, 'coordination');
  assert.equal(order.timeline.at(-1).status, 'in_progress');
  await assert.rejects(service.action(order.id, external, { type: 'accept' }), /工单不存在/);
  const coordinating = await service.action(order.id, coordinator, { type: 'accept' });
  assert.equal(coordinating.canAssignExternal, true);
  assert.equal(coordinating.canHandle, false);
  assert.deepEqual(coordinating.transferProviders.map((p) => p.id), [external.providerId]);
  await assert.rejects(service.action(order.id, coordinator, { type: 'schedule' }), /指定外派服务商/);
  await assert.rejects(service.complete(order.id, coordinator, {}, []), /指定外派服务商/);
  await assert.rejects(service.action(order.id, coordinator, {
    type: 'assignExternalVisit', providerId: receiver.providerId, staffId: receiver.id,
  }), /请选择外派服务商/);
  await service.action(order.id, coordinator, {
    type: 'assignExternalVisit', providerId: external.providerId, staffId: external.id, note: '带备用线',
  });
  assert.deepEqual(notifications, [coordinator.id, external.id]);
  assert.equal(order.tasks.at(-1).stage, 'visit');
  assert.equal(transferMessage(order).note, '核对现场电源\n带备用线');
  const visit = await service.action(order.id, external, { type: 'accept' });
  assert.equal(visit.canHandle, true);
  assert.equal(visit.canAssignExternal, false);
  await service.action(order.id, external, {
    type: 'transferVisit', providerId: external.providerId, staffId: replacement.id, note: '同服务商改派',
  });
  await service.action(order.id, replacement, { type: 'accept' });
  order.checkIn = { taskId: order.tasks.at(-1).id, at };
  await service.complete(order.id, replacement, { cause: '线路故障', solution: '更换线缆' },
    [{ buffer: Buffer.from('ffd8ff', 'hex'), size: 3 }]);
  const events = order.externalDeliveries.map(({ event }) => event);
  assert.deepEqual(events.map((e) => e.eventType), ['external_dispatch.requested', 'external_dispatch.assigned',
    'external_dispatch.reassigned', 'external_dispatch.completed']);
  assert.deepEqual(events.map((e) => e.dispatch.version), [1, 2, 3, 4]);
  assert.equal(new Set(events.map((e) => e.dispatch.id)).size, 1);
  assert.equal(events[0].dispatch.assignee, null);
  assert.equal(events[1].dispatch.assignee.id, external.id);
  assert.equal(events[3].dispatch.assignee.id, replacement.id);
  assert.equal(events[3].resolution.solution, '更换线缆');
});

test('取消外派生成终态事件，重新申请创建新的外派记录', async () => {
  const order = acceptedOrder();
  const coordinator = { id: 'recCoordinator', name: '协调员' };
  const service = new WorkOrdersService({
    get: async () => order, save: async () => {}, sync: async () => {}, sendAssignment: async () => 'sent',
  }, {
    externalCoordinator: async () => coordinator, transferTarget: async () => sender,
    transferCandidates: async () => [], transferProviders: async () => [],
  });
  await service.action(order.id, sender, { type: 'requestExternalVisit', note: '申请说明' });
  await service.action(order.id, coordinator, { type: 'accept' });
  await service.action(order.id, coordinator, { type: 'cancelExternalVisit', reason: '取消说明' });
  assert.equal(order.tasks.at(-1).assignee.id, sender.id);
  assert.equal(order.externalDispatch.status, 'cancelled');
  const cancelled = order.externalDeliveries.at(-1).event;
  assert.equal(cancelled.eventType, 'external_dispatch.cancelled');
  assert.equal(cancelled.dispatch.version, 2);
  await service.action(order.id, sender, { type: 'accept' });
  await service.action(order.id, sender, { type: 'requestExternalVisit', note: '再次申请',
    communication: { situation: '复核', arrangement: '再次上门' } });
  assert.notEqual(order.externalDispatch.id, cancelled.dispatch.id);
  assert.equal(order.externalDispatch.version, 1);
});

test('Webhook 失败保留同一事件，补发使用签名的原始消息，成功后清除待投递', async (t) => {
  const order = acceptedOrder();
  order.externalDispatch = { id: 'dispatch-1', version: 0, status: 'awaiting_coordination' };
  recordExternalDispatch(order, 'requested', at);
  const secret = 'test-secret-1234567890-1234567890';
  const keys = ['AISERVICE_EXTERNAL_DISPATCH_WEBHOOK_URL', 'AISERVICE_EXTERNAL_DISPATCH_WEBHOOK_SECRET'];
  const original = keys.map((key) => process.env[key]);
  t.after(() => keys.forEach((key, i) => {
    if (original[i] === undefined) delete process.env[key];
    else process.env[key] = original[i];
  }));
  process.env[keys[0]] = 'https://receiver.example/aftersales';
  process.env[keys[1]] = secret;
  const bodies = [];
  t.mock.method(globalThis, 'fetch', async (_target, options) => {
    const { body, headers } = options;
    const timestamp = headers['X-Aiservice-Timestamp'];
    assert.equal(headers['X-Aiservice-Signature'], 'sha256=' + createHmac('sha256', secret).update(timestamp + '.' + body).digest('hex'));
    assert.equal(headers['X-Aiservice-Event-Id'], JSON.parse(body).eventId);
    bodies.push(body);
    return new Response(null, { status: bodies.length === 1 ? 503 : 204 });
  });
  const store = new WorkStore();
  t.mock.method(store, 'upsert', async () => {});
  const put = t.mock.method(store, 'put', async () => {});
  await store.sync(order);
  const stored = JSON.parse(put.mock.calls.at(-1).arguments[1]['工单数据']);
  assert.equal(stored.externalDeliveries[0].attempts, 1);
  await store.sync({ ...stored, rowId: order.rowId });
  assert.equal(bodies.length, 1);
  stored.externalDeliveries[0].retryAt = 0;
  await store.sync({ ...stored, rowId: order.rowId });
  assert.deepEqual(bodies, [bodies[0], bodies[0]]);
  assert.equal(put.mock.calls.at(-1).arguments[1]['同步状态'], '已同步');
  assert.deepEqual(JSON.parse(put.mock.calls.at(-1).arguments[1]['工单数据']).externalDeliveries, []);
});

test('卡片发送失败时仍同步待办，重试复用同一派单标识', async (t) => {
  const order = acceptedOrder();
  order.tasks[0].status = 'transferred';
  order.tasks.push({ id: 'new-task', assignee: receiver, status: 'waiting', notify: true, assignedAt: at });
  order.history.push({ id: 'history1', label: '转派上门', actor: sender.name, at, note: '服务商 · 上门人员 · 测试 · 带网线' });
  assert.deepEqual(transferMessage(order), { from: sender.name, note: '测试 · 带网线' });
  const store = new WorkStore();
  const notifications = [];
  t.mock.method(store, 'notify', async (_ticket, openId, taskId) => {
    assert.equal(openId, receiver.openId);
    notifications.push(taskId);
    if (notifications.length === 1) throw Error('临时发送失败');
    return 'message1';
  });
  t.mock.method(store, 'save', async () => {});
  const upsert = t.mock.method(store, 'upsert', async () => {});
  const put = t.mock.method(store, 'put', async () => {});
  await store.sync(order);
  assert.ok(upsert.mock.calls.some(({ arguments: args }) => args[0] === 'tasks' && args[1] === 'new-task' && args[2]['待办状态'] === '待接单'));
  assert.equal(put.mock.calls.at(-1).arguments[1]['同步状态'], '待同步');
  await store.sync(order);
  await store.sync(order);
  assert.deepEqual(notifications, ['new-task', 'new-task']);
  assert.equal(order.tasks.at(-1).messageId, 'message1');
  assert.equal(put.mock.calls.at(-1).arguments[1]['同步状态'], '已同步');
});
