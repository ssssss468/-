const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
let query;
function load(file) {
  const mod = new Module(file, module);
  mod.paths = Module._nodeModulePaths(root);
  const element = tag => ({ children }) => React.createElement(tag, null, children);
  mod.require = name => {
    if (name.endsWith('.css')) return {};
    if (name === 'react') return { ...React, useState: initial => [initial === null ? 'debug' : initial, () => {}] };
    if (name === '@tanstack/react-query') return {
      useQuery: () => query, useMutation: () => ({ isPending: false }), useQueryClient: () => ({}),
    };
    if (name.includes('getAxiosForBackend')) return { axiosForBackend: {} };
    if (name === 'sonner') return { toast: {} };
    if (name === '@shared/delivery-source/requirement-visibility')
      return require('../dist/shared/delivery-source/requirement-visibility');
    if (name.includes('components/ui/')) return new Proxy({}, { get: (_, key) => element(key === 'Button' ? 'button' : 'div') });
    if (name.endsWith('/api-error')) return load(path.join(root, 'client/src/delivery/legacy/utils/api-error.ts'));
    return require(name);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
    fileName: file,
  }).outputText, file);
  return mod.exports;
}
const PC = load(path.join(root, 'client/src/delivery/legacy/pages/ticket-detail/DeliveryProviderTransferFields.tsx')).default;
const Mobile = load(path.join(root, 'client/src/delivery/legacy/pages/m/components/DebuggingTransferActions.tsx')).default;
function views() {
  return [
    renderToStaticMarkup(React.createElement(PC, {
      document: { ticketId: 'test', revision: 0, needConstruction: false, debugMode: 'onsite',
        providerStaffNames: {}, constructionTransferState: { canTransfer: false } }, refresh: async () => {},
    })),
    renderToStaticMarkup(React.createElement(Mobile, { ticketId: 'test', refresh: async () => {} })),
  ];
}
test('PC转派弹窗和手机操作区展示服务端具体原因', () => {
  query = { data: { canTransfer: false, reason: '本工单已进入待验收，不能转派调试服务商' } };
  for (const html of views()) {
    assert.match(html, /role="alert"/);
    assert.match(html, /本工单已进入待验收，不能转派调试服务商/);
    assert.doesNotMatch(html, /当前状态或权限不可转派|确认内部转派并推送/);
  }
});
test('加载中不误报禁止；接口失败独立提示读取失败', () => {
  query = { isLoading: true };
  for (const html of views()) {
    assert.match(html, /正在读取转派权限/);
    assert.doesNotMatch(html, /role="alert"/);
  }
  query = { isError: true, error: new Error('network') };
  for (const html of views()) assert.match(html, /转派权限读取失败/);
});
