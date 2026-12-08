require('reflect-metadata');
const assert = require('node:assert/strict');
const test = require('node:test');
const { WorkOrdersService } = require('../dist/server/modules/work-orders/work-orders.service.js');
const { WorkStore } = require('../dist/server/modules/work-orders/work-store.js');
const { transferMessage } = require('../dist/server/modules/work-orders/work-order.model.js');

const sender = { id: 'recSender', name: '接单员' };
const receiver = { id: 'recReceiver', name: '上门人员', openId: 'ou_receiver', providerId: 'recProvider' };
const at = '2026-12-08T08:00:00.000Z';

function acceptedOrder() {
  return {
    id: 'order1', rowId: 'recOrder', number: 'AS-TEST', status: 'working', mode: 'onsite',
    tasks: [{ id: 'old-task', assignee: sender, status: 'accepted', stage: 'visit', assignedAt: at, acceptedAt: at }],
    history: [], timeline: [], photos: [], customerPhotos: [],
  };
}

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
