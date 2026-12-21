const { test } = require('node:test');
const assert = require('node:assert/strict');
const { fixture, completed, debugFile } = require('../scripts/check-debugging-inspection-service.cjs');

test('调试检查清单允许单个附件、单张图片及混合资料，保存后读取一致', async () => {
  const image = { ...debugFile, name: '调试检查清单.png', filePath: 'debugging/order-1/checklist.png' };
  for (const checklist of [[debugFile], [image], [debugFile, image]]) {
    const state = completed();
    state.draft.files.debugInspection = checklist;
    const current = fixture({ needConstruction: false, state });
    await current.send({ action: 'task', task: 'devices', draft: state.draft });
    const saved = await current.get();
    assert.deepEqual(saved.state.draft.files.debugInspection, checklist);
    assert.ok(saved.state.done.includes('devices'));
  }
});

test('调试检查清单合计为零时可暂存，不能完成设备调试或提交回单', async () => {
  const state = completed();
  state.draft.files.debugInspection = [];
  const current = fixture({ needConstruction: false, state });
  await current.send({ action: 'save', draft: state.draft });
  await assert.rejects(current.send({ action: 'task', task: 'devices', draft: state.draft }), /调试检查清单/);
  await assert.rejects(current.send({ action: 'receipt' }), /调试检查清单/);
  assert.deepEqual((await current.get()).state.draft.files.debugInspection, []);
});
