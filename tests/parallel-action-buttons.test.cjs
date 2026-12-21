const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const file = path.resolve(__dirname, '../shared/delivery-source/ticket-actions.ts');
const mod = new Module(file, module);
mod.paths = Module._nodeModulePaths(path.dirname(file));
const nativeRequire = mod.require.bind(mod);
mod.require = id => id === './delivery-fields'
  ? { readDeliveryFieldValues: value => ({
    projectManagerStaffId: value?.projectManagerStaffId ?? null,
    debugStaffId: value?.debugStaffId ?? null,
  }) }
  : nativeRequire(id);
mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const { deliveryTicketActions } = mod.exports;
const actor = {
  staffId: 'staff',
  staffType: 'internal_service',
  admin: true,
  permissions: new Set(),
};
const base = {
  ticketType: 'delivery',
  needConstruction: true,
  dispatchMode: 'onsite',
  currentNode: 'construction',
  status: 'pending_construction',
  projectId: 'project',
  deliveryFields: {},
};

test('parallel construction review appears after construction submission while current node stays construction', () => {
  const actions = deliveryTicketActions({
    ...base,
    constructionExecution: {
      submittedAt: '2026-12-21T03:00:00.000Z',
      review: { result: 'pending' },
    },
  }, actor, false);
  assert.ok(actions.includes('construction:review'));
});

test('parallel debugging review appears after external debugging submission independently of construction node', () => {
  const actions = deliveryTicketActions({
    ...base,
    debuggingExecution: {
      receiptAt: '2026-12-21T03:00:00.000Z',
      customerAt: '2026-12-21T03:10:00.000Z',
      reviewRequired: true,
      reviewResult: null,
    },
  }, actor, true);
  assert.ok(actions.includes('debugging:review'));
});

test('unsubmitted parallel execution does not expose either review button', () => {
  const actions = deliveryTicketActions(base, actor, true);
  assert.equal(actions.includes('construction:review'), false);
  assert.equal(actions.includes('debugging:review'), false);
});
