const fs = require('fs');
const path = require('path');
const Module = require('module');
const assert = require('assert/strict');
const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');
const modules = new Map();
function shared(file) {
  file = path.resolve(file);
  if (modules.has(file)) return modules.get(file).exports;
  const mod = new Module(file, module);
  modules.set(file, mod);
  mod.paths = Module._nodeModulePaths(root);
  const original = mod.require.bind(mod);
  mod.require = id => id.startsWith('.')
    ? shared(path.resolve(path.dirname(file), id) + '.ts') : original(id);
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, file);
  return mod.exports;
}
const construction = shared(root + '/shared/delivery-source/construction-execution.ts');
const source = root + '/server/modules/delivery/legacy/modules/ticket/construction-execution.service.ts';
const mod = new Module(source, module);
mod.paths = Module._nodeModulePaths(root);
class BusinessError extends Error {}
const decorator = () => () => {};
mod.require = id => {
  if (id === 'zod') return require(root + '/node_modules/zod');
  if (id === 'node:crypto') return require(id);
  if (id === '@nestjs/common') return {
    Optional: decorator, Inject: decorator, Injectable: decorator,
    BadRequestException: BusinessError, NotFoundException: BusinessError,
    ForbiddenException: BusinessError, ConflictException: BusinessError,
  };
  if (id === 'drizzle-orm') return { and: () => null, eq: () => null, sql: () => null };
  if (id.startsWith('@shared/')) return id.endsWith('/api.interface') ? construction
    : shared(root + '/shared/' + id.slice(8) + '.ts');
  if (id.endsWith('/schema')) return { ticket: {}, ticketExecRecord: {} };
  return {};
};
mod._compile(ts.transpileModule(fs.readFileSync(source, 'utf8'), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true,
  },
}).outputText, source);

function harness(ready = false) {
  const budgetResult = ready ? { items: [] } : { items: [], error: '施工清单校验尚未接入' };
  const row = {
    id: 'construction-test', ticketType: 'delivery', currentNode: 'construction',
    status: 'in_progress', deliveryRevision: 0, updatedAt: new Date(),
    appointmentAt: new Date('2026-12-15T08:00:00Z'),
    constructionExecution: construction.constructionStateSchema.parse({
      signIn: { time: '2026-12-15T09:00:00Z', longitude: 113, latitude: 23 },
    }),
  };
  const writes = [];
  const records = [];
  const logs = [];
  const tx = {
    update: () => ({
      set: patch => ({
        where: () => ({
          returning: async () => {
            writes.push(structuredClone(patch));
            Object.assign(row, structuredClone(patch));
            return [{ id: row.id }];
          },
        }),
      }),
    }),
    insert: () => ({ values: async record => records.push(structuredClone(record)) }),
  };
  const db = { ...tx, transaction: async callback => callback(tx) };
  const service = new mod.exports.ConstructionExecutionService(
    db,
    {
      getTicketOrThrow: async id => {
        assert.equal(id, row.id);
        return row;
      },
      nextExecRecordNo: async () => 'R-' + (records.length + 1),
      writeLog: async (...args) => logs.push(args),
    },
    { get: async () => ({ debugMode: 'remote', source: { acceptanceRequirement: 'online' }, values: { constructionChecklistUrl: '' } }) },
    { requireWorker: async (id, operator) => {
      assert.equal(id, row.id);
      assert.equal(operator, 'worker');
    } },
    {},
    { parse: async () => budgetResult },
    { progress: async () => {}, deliver: async () => {} },
  );
  if (ready) {
    const realGet = service.get.bind(service);
    service.get = async id => ({ ...await realGet(id), requirementsReady: true });
  }
  return {
    row, writes, records, logs, service,
    send: (action, draft) => service.command(row.id, {
      action, draft, revision: row.deliveryRevision,
    }, 'worker'),
  };
}
function completeDraft(id, count) {
  const attachment = {
    name: '施工清单.xlsx', url: 'https://example.com/checklist.xlsx',
    filePath: 'construction/' + id + '/checklist.xlsx',
  };
  const draft = construction.constructionDraftSchema.parse({
    hiddenRecords: [{ part: '一号口', item: '布线', spec: '按图', quantity: '1' }],
  });
  for (const requirement of construction.CONSTRUCTION_BASE_REQUIREMENTS) {
    draft.files[requirement.key] = Array.from({
      length: requirement.key === 'checklist' ? count : requirement.min,
    }, () => ({ ...attachment }));
  }
  return draft;
}
(async () => {
  const initial = harness();
  const doc = await initial.service.get(initial.row.id);
  assert.deepEqual(doc.requirements.find(rule => rule.key === 'checklist'), {
    key: 'checklist', label: '施工检查清单', min: 1, max: 2, stage: 'finish',
  });
  assert.equal(doc.requirementsReady, false);
  assert.equal(doc.state.checklistPolicyVersion, undefined);
  const draft = completeDraft(initial.row.id, 1);
  await initial.send('save', draft);
  const restored = await initial.service.get(initial.row.id);
  assert.deepEqual(restored.state.draft.files.checklist, draft.files.checklist);
  assert.equal(initial.row.status, 'in_progress');
  assert.equal(restored.state.submittedAt, null);
  assert.equal(restored.state.checklistPolicyVersion, undefined);
  assert.equal(initial.writes.length, 1);
  assert.equal(initial.records.length, 1);

  const rejectedRevision = initial.row.deliveryRevision;
  await assert.rejects(initial.send('save', completeDraft(initial.row.id, 3)), /最多上传2份/);
  const crossTicket = completeDraft(initial.row.id, 1);
  crossTicket.files.checklist[0].filePath = 'construction/other/checklist.xlsx';
  await assert.rejects(initial.send('save', crossTicket), /当前工单/);
  assert.equal(initial.row.deliveryRevision, rejectedRevision);
  assert.equal(initial.writes.length, 1);
  assert.deepEqual((await initial.service.get(initial.row.id)).state.draft.files.checklist, draft.files.checklist);
  await assert.rejects(initial.send('submit', draft), /施工清单校验尚未接入/);
  assert.equal(initial.row.deliveryRevision, rejectedRevision);
  assert.equal(initial.row.constructionExecution.submittedAt, null);
  assert.equal(initial.row.constructionExecution.checklistPolicyVersion, undefined);

  const missing = harness(true);
  await assert.rejects(missing.send('submit', completeDraft(missing.row.id, 0)), /施工检查清单/);
  assert.equal(missing.writes.length, 0);
  assert.equal(missing.records.length, 0);
  for (const count of [1, 2]) {
    const ready = harness(true);
    const submitted = await ready.send('submit', completeDraft(ready.row.id, count));
    assert.equal(submitted.state.draft.files.checklist.length, count);
    assert.equal(submitted.state.checklistPolicyVersion, 1);
    assert(submitted.state.submittedAt);
    assert.equal(submitted.state.review.result, 'pending');
    assert.equal(ready.row.status, 'pending_internal_acceptance');
    assert.equal(ready.writes.length, 1);
    assert.equal(ready.records.length, 1);
    assert.equal(ready.logs.length, 1);
    assert.equal((await ready.service.get(ready.row.id)).state.checklistPolicyVersion, 1);
  }
  console.log('PASS real ConstructionExecutionService checklist requirements, save/reread, count/path rejection, readiness gate, 0/1/2-file submission and policy stamping');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
