const assert = require('node:assert/strict');
const { constructionNodeComplete, debuggingNodeComplete, subsystemPhotoRules } = require('./validation.cjs');
const file = { name: '现场.jpg', url: 'https://example.com/现场.jpg', filePath: '现场.jpg' };
const construction = {
  appointmentAt: null, state: { submittedAt: null, customerReceivedAt: null },
  requirementsReady: true, requirements: [
    { key: 'before', min: 1, max: 2, stage: 'execution' },
    { key: 'process-photo', min: 1, max: 2, stage: 'process' },
    { key: 'finish', min: 1, max: 2, stage: 'finish' },
  ],
};
const draft = { files: {} };
for (const [step, key] of [['execution','before'], ['process','process-photo'], ['finish','finish']]) {
  assert.equal(constructionNodeComplete(construction, draft, step, true), false);
  draft.files[key] = [file, file];
  assert.equal(constructionNodeComplete(construction, draft, step, true), true);
  draft.files[key].push(file);
  assert.equal(constructionNodeComplete(construction, draft, step, true), false);
  draft.files[key] = [];
  assert.equal(constructionNodeComplete(construction, draft, step, true), false);
}
construction.requirements = construction.requirements.filter(rule => rule.stage !== 'process');
assert.equal(constructionNodeComplete(construction, draft, 'process', true), true);
construction.requirementsReady = false;
assert.equal(constructionNodeComplete(construction, draft, 'process', true), false);
draft.files.before = [file];
assert.equal(constructionNodeComplete(construction, draft, 'execution', true), true);
assert.equal(constructionNodeComplete(construction, draft, 'appointment', true), false);
construction.appointmentAt = '2026-12-16T08:00:00Z';
assert.equal(constructionNodeComplete(construction, draft, 'appointment', true), true);
assert.equal(constructionNodeComplete(construction, draft, 'sign', false), false);
assert.equal(constructionNodeComplete(construction, draft, 'sign', true), true);
assert.equal(constructionNodeComplete(construction, draft, 'customer', true), false);
construction.state.customerReceivedAt = construction.appointmentAt;
assert.equal(constructionNodeComplete(construction, draft, 'customer', true), true);

const debug = {
  state: { done: [], receiptAt: null, customerAt: null, visits: [], appointmentAt: null, returnPunch: null },
  fields: { values: { subsystemIds: ['s1'] }, subsystems: [], source: { acceptanceRequirement: 'none' } },
  inspectionContext: { constructionInternal: false, checklistStatus: 'not_applicable', files: [] },
};
const debugDraft = { values: {}, files: {} };
for (const task of ['inspection', 'devices', 'training']) assert.equal(debuggingNodeComplete(debug, debugDraft, task), false);
const subsystem = { id: 's1', name: '隔离子系统', productType: '停车收费', source: 'base', photoCategories: ['0'], missingFields: [] };
debug.fields.subsystems = [subsystem];
debugDraft.values['subsystem:s1'] = '设备调试完成';
debugDraft.files.debugInspection = [file];
for (const rule of subsystemPhotoRules(subsystem).rules) {
  if (rule.required) debugDraft.files['sub:s1:' + rule.key] = Array(rule.min).fill(file);
}
assert.equal(debuggingNodeComplete(debug, debugDraft, 'devices'), true);
delete debugDraft.files.debugInspection;
assert.equal(debuggingNodeComplete(debug, debugDraft, 'devices'), false);
debugDraft.values = { equipmentConsistent: '一致', constructionResult: '合格' };
assert.equal(debuggingNodeComplete(debug, debugDraft, 'inspection'), true);
debugDraft.values.equipmentConsistent = '不一致';
assert.equal(debuggingNodeComplete(debug, debugDraft, 'inspection'), false);
debugDraft.values.inconsistentNote = '设备数量不同';
assert.equal(debuggingNodeComplete(debug, debugDraft, 'inspection'), true);
debug.inspectionContext.checklistStatus = 'unavailable';
assert.equal(debuggingNodeComplete(debug, debugDraft, 'inspection'), false);
debugDraft.values.trainingStart = '2026-12-16T09:00';
debugDraft.values.trainingEnd = '2026-12-16T10:00';
debugDraft.files.training = [file];
assert.equal(debuggingNodeComplete(debug, debugDraft, 'training'), true);
debug.state.done = ['training'];
debugDraft.values.trainingEnd = '2026-12-16T08:00';
assert.equal(debuggingNodeComplete(debug, debugDraft, 'training'), false);
assert.equal(debuggingNodeComplete(debug, debugDraft, 'acceptance'), false);
debug.state.customerAt = '2026-12-16T11:00:00Z';
assert.equal(debuggingNodeComplete(debug, debugDraft, 'acceptance'), true);
assert.equal(debuggingNodeComplete(debug, debugDraft, 'appointment'), false);
debug.state.appointmentAt = '2026-12-16T08:00:00Z';
assert.equal(debuggingNodeComplete(debug, debugDraft, 'appointment'), true);
debug.state.visits = [{ at: debug.state.appointmentAt, outAt: debug.state.appointmentAt }];
assert.equal(debuggingNodeComplete(debug, debugDraft, 'checkin'), true);
assert.equal(debuggingNodeComplete(debug, debugDraft, 'return'), false);
debug.state.returnPunch = { at: debug.state.appointmentAt };
assert.equal(debuggingNodeComplete(debug, debugDraft, 'return'), false);
debug.state.visits[0].returned = debug.state.returnPunch;
assert.equal(debuggingNodeComplete(debug, debugDraft, 'return'), true);
debug.state.pendingDeparture = { id: 'next-trip', point: debug.state.returnPunch };
assert.equal(debuggingNodeComplete(debug, debugDraft, 'checkin'), false);
assert.equal(debuggingNodeComplete(debug, debugDraft, 'return'), false);
debug.state.pendingDeparture = null;
debug.state.receiptAt = debug.state.appointmentAt;
assert.equal(debuggingNodeComplete(debug, debugDraft, 'devices'), true);
console.log('PASS 施工三段数量边界/删图/清单失败/零条目，调试填齐/删改/旧完成标记及预约签到客户回程');
