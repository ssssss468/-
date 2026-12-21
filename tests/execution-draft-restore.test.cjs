const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { fixture, debugFile } = require('../scripts/check-debugging-inspection-service.cjs');
const appointment = '2026-12-23T04:13:00.000Z';

test('debugging save survives independent GETs and preserves earlier snapshots after continuing', async () => {
  const f = fixture({ debugMode: 'onsite', needConstruction: false });
  await f.send({ action: 'appointment', appointmentAt: appointment });
  const draft = { values: { equipmentConsistent: '一致', trainingStart: '2026-12-21T09:00' }, files: { debugInspection: [debugFile] } };
  await f.send({ action: 'save', draft, summary: '第一天完成核查' });
  for (let i = 0; i < 2; i++) {
    const doc = await f.get();
    assert.equal(doc.state.appointmentAt, appointment);
    assert.deepEqual(doc.state.draft, draft);
    assert.equal(doc.saves[0].appointmentAt, appointment);
    assert.deepEqual(doc.saves[0].draft, draft);
  }
  const next = structuredClone(draft);
  next.values.trainingEnd = '2026-12-21T10:00';
  await f.send({ action: 'save', draft: next, summary: '继续填写' });
  const reentered = await f.get();
  assert.deepEqual(reentered.state.draft, next);
  assert.deepEqual(reentered.saves[0].draft, draft);
  assert.deepEqual(reentered.saves[1].draft.files, draft.files);
});

test('construction saves appointment, fields and attachments and restores through new service instances', async () => {
  const harness = path.resolve(__dirname, '../scripts/check-debugging-inspection-service.cjs');
  const m = new Module(harness, module);
  m.paths = Module._nodeModulePaths(path.dirname(harness));
  m._compile(fs.readFileSync(harness, 'utf8') + '\nmodule.exports.loadForRestoreTest=load;', harness);
  const { ConstructionExecutionService } = m.exports.loadForRestoreTest(path.resolve(__dirname, '../server/modules/delivery/legacy/modules/ticket/construction-execution.service.ts'));
  const row = { id: 'order-1', ticketType: 'delivery', currentNode: 'construction', status: 'pending_construction', deliveryRevision: 0, constructionExecution: {} };
  const db = {
    transaction: async run => run({ update: () => ({ set: patch => ({ where: () => ({ returning: async () => { Object.assign(row, structuredClone(patch)); return [{ id: row.id }]; } }) }) }) }),
    insert: () => ({ values: async () => {} }),
  };
  const support = { getTicketOrThrow: async () => structuredClone(row), nextExecRecordNo: async () => 'R', writeLog: async () => {} };
  const create = () => new ConstructionExecutionService(db, support, { get: async () => ({ debugMode: 'onsite', source: {}, values: { constructionChecklistUrl: '' } }) }, { requireWorker: async () => {} }, {}, { parse: async () => ({ items: [] }) });
  await create().command(row.id, { action: 'appointment', revision: 0, appointmentAt: appointment }, 'worker');
  const draft = { files: { before: [{ name: '施工前.png', url: 'https://files.example.test/before.png', filePath: 'construction/order-1/before.png' }] }, hiddenRecords: [], progressPct: '30', progressNote: '已完成布线', abnormalReason: '' };
  await create().command(row.id, { action: 'save', revision: 1, draft }, 'worker');
  for (let i = 0; i < 2; i++) {
    const doc = await create().get(row.id);
    assert.equal(doc.appointmentAt, appointment);
    assert.deepEqual(doc.state.draft, draft);
    assert.equal(doc.state.draftSaves[0].appointmentAt, appointment);
    assert.deepEqual(doc.state.draftSaves[0].draft, draft);
  }
});
