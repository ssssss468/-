const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, id, replacement, completeInput, selectedBriefing } = require('./debugging-transfer.test.cjs');

function pending() {
  const state = fixture({});
  Object.assign(state.data.dly_ticket[0], { status: 'pending_project', currentNode: 'project', projectId: null });
  return state;
}

test('待关联项目可内部转派并实际送出通知，保留项目、节点及其他人员', async () => {
  const { service, data, messages } = pending();
  const before = structuredClone(data.dly_ticket[0]);
  assert.equal((await service.get(id, 'manager', true)).canTransfer, true);
  await service.internal(id, { revision: 0, staffId: replacement }, 'manager', true);
  const after = data.dly_ticket[0];
  assert.equal(after.deliveryFields.debugStaffId, replacement);
  for (const key of ['status', 'currentNode', 'projectId', 'handlerStaffId']) assert.equal(after[key], before[key]);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].receiver, 'lark-replacement');
});

test('待关联项目外部转派群通知及成员回填完整打通', async () => {
  const { service, messages, data } = pending();
  const request = await service.requestExternal(id, { revision: 0 }, 'manager', true);
  assert.equal(messages.length, 1);
  const info = await service.externalInfo(id, request.requestId, 'construction-group');
  assert.equal(info.state, 'pending');
  await service.completeExternal(id, request.requestId, completeInput({ debugProjectListId: selectedBriefing.id }), 'construction-group');
  assert.equal(data.dly_ticket[0].status, 'pending_project');
  assert.equal(data.dly_ticket[0].projectId, null);
});

test('禁止原因区分身份、无需调试、待验收及结束状态，提交同样拦截', async () => {
  const { service, data } = pending();
  assert.match((await service.get(id, 'outsider', false)).reason, /仅.*人员/);
  await assert.rejects(service.internal(id, { revision: 0, staffId: replacement }, 'outsider', false), { status: 403 });
  for (const status of ['pending_acceptance', 'completed', 'closed', 'cancelled']) {
    data.dly_ticket[0].status = status;
    const info = await service.get(id, 'manager', true);
    assert.equal(info.canTransfer, false);
    assert.ok(info.reason.length > 0);
    await assert.rejects(service.internal(id, { revision: 0, staffId: replacement }, 'manager', true),
      error => error.status === 400 && error.message === info.reason);
  }
  data.dly_ticket[0].status = 'pending_project';
  data.dly_ticket[0].dispatchMode = 'none';
  assert.match((await service.get(id, 'manager', true)).reason, /无需调试/);
});
