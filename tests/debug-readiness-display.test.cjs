const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { test } = require('node:test');
const root = path.resolve(__dirname, '..');
const ts = require(path.join(root, 'node_modules/typescript'));
const cache = new Map();
function load(relative) {
  const filename = path.resolve(root, relative);
  if (cache.has(filename)) return cache.get(filename).exports;
  const loaded = new Module(filename, module);
  cache.set(filename, loaded);
  loaded.paths = Module._nodeModulePaths(root);
  const native = loaded.require.bind(loaded);
  loaded.require = id => {
    if (id.startsWith('@shared/')) return load('shared/' + id.slice(8) + '.ts');
    if (id.startsWith('.')) {
      const target = path.resolve(path.dirname(filename), id);
      return load(path.relative(root, fs.existsSync(target) ? target : target + '.ts'));
    }
    return native(id);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, filename);
  return loaded.exports;
}
const api = load('shared/delivery-source/api.interface.ts');
const states = load('shared/delivery-source/node-states.ts');
const { deriveDeliveryTicketState } = load('shared/delivery-source/ticket-state-derivation.ts');
const { mobileTaskProgress } = load('shared/delivery-source/mobile-task-progress.ts');
const { debuggingReadinessBlocked } = load('shared/delivery-source/debugging-readiness.ts');

test('approval preparation state remains distinct in PC and mobile labels, state machine and filter', () => {
  assert.equal(api.isTicketStatus('pending_debug_approval'), true);
  assert.equal(api.getTicketStatusLabel('pending_debug_approval', 'delivery', 'debugging'), '待审批及编码回填');
  assert.equal(deriveDeliveryTicketState({ ticketType: 'delivery', currentNode: 'debugging', status: 'pending_debug_approval' }).label, '待审批及编码回填');
  assert.ok(mobileTaskProgress('debugging').includes('待审批及编码回填'));
  assert.equal(mobileTaskProgress('debugging').includes('待施工完成后办理'), false);
  assert.equal(states.canTransition('debugging', 'pending_debug_approval', 'start'), false);
  assert.equal(states.canTransition('debugging', 'pending_debug_approval', 'approval_backfilled'), true);
  assert.equal(states.DELIVERY_NODE_TRANSITIONS.debugging.find(item => item.from === 'pending_subsystem' && item.action === 'link_subsystem').to, 'pending_debug_approval');
});

test('pending state and explicit service failure block new execution while ready and preserved histories continue', () => {
  assert.equal(debuggingReadinessBlocked({ status: 'pending_debug_approval' }), true);
  assert.equal(debuggingReadinessBlocked({ status: 'pending_debugging', readiness: { ready: false, reasons: ['仍待审批'] } }), true);
  assert.equal(debuggingReadinessBlocked({ status: 'pending_debugging', readiness: { ready: true, reasons: [] } }), false);
  assert.equal(debuggingReadinessBlocked({ status: 'in_progress', readiness: { ready: false, reasons: ['历史批准未知'], preserved: true } }), false);
  assert.equal(debuggingReadinessBlocked({ status: 'pending_debugging' }), false);
});

test('browser fixture scenarios satisfy the real schemas including retained legacy visit fields', () => {
  const previousWindow = global.window;
  global.window = { dispatchEvent: () => {} };
  try {
    load('.scratch/debug-approval-readiness/ui/boundary.tsx');
    const { debuggingState } = load('shared/delivery-source/debugging-execution.ts');
    for (const scenario of ['pending', 'failed', 'partial', 'ready', 'construction', 'legacy', 'unlinked']) {
      const doc = global.window.readinessFixture.setScenario(scenario);
      assert.equal(debuggingState.safeParse(doc.state).success, true, scenario);
    }
    const legacy = global.window.readinessFixture.setScenario('legacy');
    assert.equal(legacy.state.visits[0].id, 'isolated-history');
    assert.equal(legacy.state.visits[0].outAt, null);
    assert.equal(legacy.readiness.preserved, true);
  } finally {
    global.window = previousWindow;
  }
});
