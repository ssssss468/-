const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const React = require('react');
const ts = require('typescript');
let result, query, closed, refreshed, reads;
test('任务页施工派单按钮打开实际派单操作，而非弹出 PC 提示', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../client/src/delivery/legacy/pages/m/MyWorkPage.tsx'), 'utf8');
  const ast = ts.createSourceFile('MyWorkPage.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let click;
  function visit(node) {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Button' &&
      node.children.some(c => ts.isJsxText(c) && c.text.trim() === '施工派单')) {
      click = node.openingElement.attributes.properties.find(p => p.name?.text === 'onClick')?.initializer?.expression?.getText(ast);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert(click, '施工派单需要真实操作');
  let opened, notice;
  require('node:vm').runInNewContext(`(${click})()`, {
    requestLeave: next => next(), setDispatch: value => { opened = value; },
    toast: { info: value => { notice = value; } },
  });
  assert.equal(opened, 'construction');
  assert.equal(notice, undefined);
});
test('任务页施工和调试派单按钮只在对应服务端权限存在时展示', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../client/src/delivery/legacy/pages/m/MyWorkPage.tsx'), 'utf8');
  assert(!source.includes('请联系管理员在 PC 端办理'));
  const ast = ts.createSourceFile('MyWorkPage.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const expressions = new Map();
  function visit(node) {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText(ast) === 'Button') {
      const label = node.children.find(c => ts.isJsxText(c) && ['施工派单', '调试派单'].includes(c.text.trim()));
      if (label) {
        let parent = node.parent;
        while (parent && !ts.isJsxExpression(parent)) parent = parent.parent;
        expressions.set(label.text.trim(), parent.expression.getText(ast));
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.equal(expressions.size, 2);
  for (const [label, expression] of expressions) {
    for (const permitted of [true, false]) {
      const context = {
        React, Button: 'button', canTransferConstruction: permitted, canTransferDebugging: permitted,
        showConstructionActions: label === '施工派单', showDebuggingActions: label === '调试派单',
      };
      const js = ts.transpileModule(`globalThis.rendered=(${expression});`, {
        compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
      }).outputText;
      require('node:vm').runInNewContext(js, context);
      assert.equal(!!context.rendered, permitted, label);
      if (permitted) assert.equal(context.rendered.props.children, label);
    }
  }
});
const fields = { ticketId: 'order', revision: 7, availableActions: ['construction:transfer', 'debugging:transfer'] };
function ConstructionTransferDialog() {}
function DebugTransferDialog() {}
const file = path.resolve(__dirname, '../client/src/delivery/legacy/pages/m/components/MobileProviderDispatchDialog.tsx');
function load() {
  const m = new Module(file, module);
  m.paths = module.paths;
  m.require = name => {
    if (name === '@tanstack/react-query') return { useQuery: options => { query = options; return result; } };
    if (name.endsWith('/api/delivery-fields')) return { getDeliveryFields: async id => { reads.push(id); return fields; } };
    if (name.endsWith('/DeliveryProviderTransferFields')) return { ConstructionTransferDialog, DebugTransferDialog };
    if (name.endsWith('/api-error')) return { getErrorMessage: () => '读取失败' };
    if (name.includes('/components/ui/')) return new Proxy({}, { get: (_, key) => key });
    return require(name);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText, file);
  return m.exports.default;
}
function nodes(tree) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
for (const [kind, Dialog] of [['construction', ConstructionTransferDialog], ['debugging', DebugTransferDialog]]) {
  test(kind + ' 使用真实档案读取及现有转派弹窗，成功后刷新并关闭', async () => {
    result = { data: fields, isPending: false, isError: false };
    closed = refreshed = 0; reads = [];
    const Component = load();
    const tree = Component({ ticketId: 'order', kind, onClose: () => closed++, refresh: async () => refreshed++ });
    assert.deepEqual(await query.queryFn(), fields);
    assert.deepEqual(reads, ['order']);
    const dialog = nodes(tree).find(n => n.type === Dialog);
    assert(dialog, 'must open the existing dispatch dialog');
    assert.equal(dialog.props.document.revision, 7);
    await dialog.props.refresh();
    assert.equal(refreshed, 1);
    assert.equal(closed, 1);
  });
}
test('无权限或读取失败时不加载转派表单，并提供明确提示', () => {
  const Component = load();
  for (const value of [
    { data: { ...fields, availableActions: [] }, isPending: false },
    { data: fields, isError: true, isPending: false, refetch() {} },
    { isPending: true },
  ]) {
    result = value;
    const all = nodes(Component({ ticketId: 'order', kind: 'construction', onClose() {}, refresh: async () => {} }));
    assert(!all.some(n => n.type === ConstructionTransferDialog || n.type === DebugTransferDialog));
  }
});
