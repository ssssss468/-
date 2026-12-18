const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { fixture, debugFile, now } = require('../scripts/check-debugging-inspection-service.cjs');
const draft = { values: { equipmentConsistent: '一致', constructionResult: '合格' }, files: { debugInspection: [debugFile] } };
function make() {
  const f = fixture({ debugMode: 'onsite', needConstruction: false });
  f.fieldDoc.values.subsystemIds = [];
  f.fieldDoc.subsystems = [];
  f.row.status = 'pending_subsystem';
  f.service.readinessService = {
    inspect: async () => ({ ready: false, status: 'pending_subsystem', reasons: ['请先关联子系统'], protected: false, preserved: false }),
    requireReady: async () => { throw Error('请先关联子系统'); },
  };
  return f;
}
test('unassociated preparation saves fields and files, reloads history and retries idempotently without execution', async () => {
  const f = make();
  const body = { action: 'save', revision: 0, requestId: randomUUID(), summary: '提前准备核查资料', draft };
  const saved = await f.send(body);
  assert.deepEqual(saved.state.draft, draft);
  assert.equal(saved.status, 'pending_subsystem');
  assert.equal(saved.state.visits.length, 0);
  assert.deepEqual(saved.state.done, []);
  assert.equal(f.snapshots[0].executionPayload.preparation, true);
  assert.equal(saved.saves[0].visitId, 'preparation');
  assert.equal(saved.saves[0].summary, body.summary);
  await f.send(body);
  assert.equal(f.snapshots.length, 1);
  await assert.rejects(f.send({ ...body, summary: '冲突内容' }), /已使用/);
  await f.send({ action: 'appointment', appointmentAt: now });
  assert.equal(f.snapshots.at(-1).executionPayload.preparation, true);
  assert.deepEqual((await f.get()).state.draft, draft);
});
test('formal actions, foreign files, readonly actors and stale versions remain rejected', async () => {
  const f = make();
  for (const body of [
    { action: 'task', task: 'inspection', draft },
    { action: 'receipt' },
    { action: 'sign', longitude: 113, latitude: 23 },
  ]) await assert.rejects(f.send(body), /补齐关联子系统/);
  await assert.rejects(f.send({ action: 'save', draft }, 'assistant'), /权限|无权|只读|仅/);
  await assert.rejects(f.send({ action: 'save', draft: { values: {}, files: { debugInspection: [{ ...debugFile, filePath: 'debugging/other/file' }] } } }), /当前工单/);
  await f.send({ action: 'save', draft });
  await assert.rejects(f.send({ action: 'save', revision: 0, draft }), /刷新/);
  assert.equal(f.snapshots.length, 1);
});
