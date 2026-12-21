const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
// Reuse the existing real-service test harness; only DB, identity and checklist I/O are isolated.
const fixtureFile = path.join(root, 'scripts/check-construction-checklist-service.cjs');
const fixtureModule = new Module(fixtureFile, module);
fixtureModule.paths = Module._nodeModulePaths(root);
fixtureModule._compile(
  fs.readFileSync(fixtureFile, 'utf8').split('(async () => {')[0]
    + '\nmodule.exports={harness,completeDraft,construction};',
  fixtureFile,
);
const { harness, completeDraft, construction } = fixtureModule.exports;
const checks = [];
const NativeDate = Date;
async function onDay(time, fn) {
  global.Date = class extends NativeDate {
    constructor(...args) { super(...(args.length ? args : [time])); }
    static now() { return new NativeDate(time).valueOf(); }
  };
  try { return await fn(); } finally { global.Date = NativeDate; }
}
async function run() {
  const f = harness(false);
  // Existing records with no new field must remain readable.
  delete f.row.constructionExecution.draftSaves;
  const initial = await f.service.get(f.row.id);
  assert.deepEqual(initial.state.draftSaves, []);
  const first = construction.constructionDraftSchema.parse({
    files: { before: [{ name: '第一天现场.png', url: 'https://example.test/day-one.png',
      filePath: 'construction/construction-test/day-one.png' }] },
    hiddenRecords: [{ part: '历史部位', item: '历史条目', spec: '', quantity: '' }],
    progressNote: '旧单已有的进度说明',
  });
  await onDay('2026-12-16T09:00:00+08:00', () => f.send('save', first));
  const reopened = await f.service.get(f.row.id);
  assert.deepEqual(reopened.state.draft, first);
  assert.equal(reopened.state.draftSaves[0].savedAt, '2026-12-16T01:00:00.000Z');
  assert.equal(reopened.state.draftSaves[0].revision, 1);
  assert.equal(reopened.requirementsReady, false);
  assert.equal(f.row.status, 'in_progress');
  assert.equal(reopened.state.submittedAt, null);
  assert.equal(reopened.state.review, null);
  assert.equal(reopened.state.customerToken, initial.state.customerToken);
  assert.deepEqual(reopened.state.draftSaves[0].requirements, initial.requirements.map(({key,label}) => ({key,label})));
  checks.push('未填齐且清单不可读仍可暂存；草稿、历史和revision同次持久化，不推进流程');
  const next = structuredClone(reopened.state.draft);
  next.files.before.push({ name: '第二天现场.png', url: 'https://example.test/day-two.png',
    filePath: 'construction/construction-test/day-two.png' });
  await onDay('2026-12-17T11:00:00+08:00', () => f.send('save', next));
  const second = await f.service.get(f.row.id);
  assert.equal(second.state.draft.files.before.length, 2);
  assert.equal(second.state.draftSaves.length, 2);
  assert.equal(second.state.draftSaves[0].draft.files.before.length, 1);
  assert.equal(second.state.draftSaves[1].draft.files.before.length, 2);
  assert.equal(second.state.draftSaves[1].savedAt, '2026-12-17T03:00:00.000Z');
  assert.deepEqual(second.state.draftSaves[0], reopened.state.draftSaves[0]);
  assert.equal(second.state.draft.progressNote, first.progressNote);
  assert.deepEqual(second.state.draft.hiddenRecords, first.hiddenRecords);
  checks.push('次日GET继续旧草稿并追加，两个日期的快照独立且旧数据保留');
  const frozen = structuredClone(f.row.constructionExecution);
  await assert.rejects(f.service.command(f.row.id, { action: 'save', revision: 1, draft: first }, 'worker'), /刷新/);
  await assert.rejects(f.service.command(f.row.id, { action: 'save', revision: 2, draft: first }, 'other'), /worker/);
  assert.deepEqual(f.row.constructionExecution, frozen);
  const transaction = f.service.db.transaction;
  f.service.db.transaction = async () => { throw new Error('隔离模拟落库失败'); };
  await assert.rejects(f.send('save', first), /落库失败/);
  assert.deepEqual(f.row.constructionExecution, frozen);
  assert.equal(f.row.deliveryRevision, 2);
  f.service.db.transaction = transaction;
  const invalid = structuredClone(first);
  invalid.files.checklist = [{ name: '其他工单.xlsx', url: 'https://example.test/other.xlsx',
    filePath: 'construction/other/checklist.xlsx' }];
  await assert.rejects(f.send('save', invalid), /当前工单/);
  assert.deepEqual(f.row.constructionExecution, frozen);
  checks.push('旧版本/失权/落库失败/其他工单清单均不改当前草稿或追加记录');
  const ready = harness(true);
  await ready.send('save', first);
  const beforeSubmit = structuredClone(ready.row.constructionExecution.draftSaves);
  await ready.send('submit', completeDraft(ready.row.id, 1));
  assert.equal(ready.row.status, 'pending_internal_acceptance');
  assert.deepEqual(ready.row.constructionExecution.draftSaves, beforeSubmit);
  await assert.rejects(ready.send('save', first), /已提交/);
  assert.deepEqual(ready.row.constructionExecution.draftSaves, beforeSubmit);
  checks.push('正式提交与暂存历史区分，提交后不能改写历史或再暂存');
  const legacy = harness(false);
  await legacy.send('progress', { ...first, progressPct: '20', progressNote: '历史调用方式' });
  assert.equal(legacy.row.constructionExecution.progress.length, 1);
  assert.equal(legacy.row.constructionExecution.draftSaves.length, 1);
  checks.push('旧progress接口兼容留痕，不影响save的可缺项语义');
  const report = { at: new NativeDate().toISOString(), boundary: '真实施工服务+隔离持久化；固定两天服务器时间', checks };
  const directory = path.join(root, '.scratch/construction-cross-day-save');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, 'service-results.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
run().catch(error => { console.error(error); process.exitCode = 1; });
