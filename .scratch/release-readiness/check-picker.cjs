const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const filename = path.resolve('client/src/pages/service-center/LinkPicker.tsx');
const mod = new Module(filename, module);
mod.paths = Module._nodeModulePaths(process.cwd());
const original = mod.require.bind(mod);
let buttons = [];
mod.require = name => {
  if (name === '@tanstack/react-query') return { useQuery: () => ({ data: { items: [], hasMore: false }, isFetching: false }) };
  if (name === './service-context') return { useService: () => ({ demo: false, metadata: { connected: true }, version: 1 }) };
  if (name === '@/components/ui/button') return { Button: props => {
    buttons.push(props);
    return React.createElement('button', props);
  } };
  if (name === '@/components/ui/input') return { Input: props => React.createElement('input', props) };
  if (name === '@/api') return { serviceCenter: {} };
  if (name === '@/lib/api-error') return { getApiErrorMessage: String };
  return original(name);
};
mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: {
  jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
} }).outputText, filename);
for (const disabled of [true, false]) {
  buttons = [];
  renderToStaticMarkup(React.createElement(mod.exports.LinkPicker, {
    target: 'contacts', value: ['recContact'], labels: ['实际联系人'], disabled, onChange() {},
  }));
  const trigger = buttons.find(button => button['aria-label'] === '选择关联档案');
  const clear = buttons.find(button => button['aria-label'] === '清除选择');
  assert.equal(Boolean(trigger.disabled), disabled);
  assert.equal(Boolean(clear.disabled), disabled, '禁用档案选择器时，清除选择也必须禁用');
}
console.log('PASS 真实LinkPicker禁用状态同时保护触发和清除');
