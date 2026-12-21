const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const source = fs.readFileSync(path.resolve(__dirname, '../client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel.tsx'), 'utf8');
const ast = ts.createSourceFile('panel.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let expression;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === 'submitReceipt') expression = node.initializer.getText(ast);
  ts.forEachChild(node, visit);
}
visit(ast);
function fixture({ dirty = false, issues = [], done = [], failTask = '', stale = false } = {}) {
  const calls = [], busy = [], missing = [];
  const draft = { values: { abnormalNote: '整改措施' }, files: {} };
  const doc = { revision: 7, state: { draft, done } };
  const context = {
    editable: true, busy: false, dirty, summary: '', draft, doc,
    sending: { current: false }, editRevision: { current: stale ? 6 : null },
    taskNames: [['inspection', '现场核查'], ['devices', '设备调试'], ['training', '客户培训']],
    receiptIssues: () => issues, setSubmitMissing: value => missing.push(value), setBusy: value => busy.push(value),
    crypto: { randomUUID: () => 'isolated-request' },
    mutation: { isPending: false, mutateAsync: async body => {
      calls.push(body);
      if (stale || (body.action === 'task' && body.task === failTask)) throw Error('隔离失败');
      return { revision: body.revision + 1, state: { draft, done: body.action === 'task' ? [...done, body.task] : done } };
    } },
  };
  const js = ts.transpileModule(`globalThis.submitReceipt=(${expression});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(js, context);
  return { context, calls, busy, missing };
}
test('页面移除局部重复操作区，保留暂存与提交回单', () => {
  assert(!source.includes('待补资料：'));
  assert(!source.includes('请先完成现场签到'));
  assert(!source.includes('>保存进度</Button>'));
  assert(!source.includes('onClick={completeTask}'));
  assert(source.includes('>暂存</Button>'));
  assert(source.includes('提交调试回单'));
  assert(source.includes('mx-auto grid w-full max-w-3xl grid-cols-1 gap-3 sm:grid-cols-2'));
  assert.equal((source.match(/className="min-h-11 w-full"/g) || []).length, 2);
});
test('资料有缺项时不写入，保留反馈', async () => {
  const f = fixture({ issues: [{ label: '异常说明' }] });
  await f.context.submitReceipt();
  assert.equal(f.calls.length, 0);
  assert.equal(f.missing[0][0].label, '异常说明');
});
test('未暂存资料按最新版本依次保存、完成环节、提交回单', async () => {
  const f = fixture({ dirty: true });
  await f.context.submitReceipt();
  assert.deepEqual(f.calls.map(x => x.action), ['save', 'task', 'task', 'task', 'receipt']);
  assert.deepEqual(f.calls.map(x => x.revision), [7, 8, 9, 10, 11]);
  assert.deepEqual(f.calls.filter(x => x.action === 'task').map(x => x.task), ['inspection', 'devices', 'training']);
  assert.deepEqual(f.busy, [true, false]);
});
test('已经完成的环节不重复完成', async () => {
  const f = fixture({ done: ['inspection', 'devices', 'training'] });
  await f.context.submitReceipt();
  assert.deepEqual(f.calls.map(x => x.action), ['receipt']);
});
test('环节完成或版本校验失败后停止提交', async () => {
  for (const options of [{ failTask: 'devices' }, { dirty: true, stale: true }]) {
    const f = fixture(options);
    await f.context.submitReceipt();
    assert(!f.calls.some(x => x.action === 'receipt'));
    assert.equal(f.context.sending.current, false);
    assert.equal(f.busy.at(-1), false);
  }
});
