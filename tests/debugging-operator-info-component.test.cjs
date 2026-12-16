const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');

function loadComponent(http, cache, toast, hookState) {
  let mutationOptions;
  const inputs = [];
  const ReactMock = hookState ? {
    ...React,
    useEffect: () => {},
    useRef: () => hookState.ref,
    useState: initial => {
      hookState.value ??= initial;
      return [hookState.value, next => { hookState.value = next; }];
    },
  } : React;
  const file = root + '/client/src/delivery/legacy/pages/m/components/DebuggingOperatorInfo.tsx';
  const mod = new Module(file, module);
  mod.paths = Module._nodeModulePaths(root);
  const native = mod.require.bind(mod);
  mod.require = id => {
    if (id === 'react') return ReactMock;
    if (id === '@tanstack/react-query') return {
      useQueryClient: () => cache,
      useMutation: options => {
        mutationOptions = options;
        return { isPending: false, isError: false, error: null, reset() {} };
      },
    };
    if (id === '@lark-apaas/client-toolkit/utils/getAxiosForBackend') return { axiosForBackend: http };
    if (id === 'sonner') return { toast };
    if (id.endsWith('/ui/input')) return {
      Input: props => {
        inputs.push(props);
        return React.createElement('input', {
        value: props.value,
        maxLength: props.maxLength,
        placeholder: props.placeholder,
        disabled: props.disabled,
        onChange: () => {},
        });
      },
    };
    if (id.endsWith('/ui/button')) return {
      Button: props => React.createElement('button', { disabled: props.disabled }, props.children),
    };
    if (id.includes('api-error')) return { getErrorMessage: () => '保存失败' };
    return native(id);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    },
  }).outputText, file);
  return { Component: mod.exports.default, inputs, get mutationOptions() { return mutationOptions; } };
}

const document = operatorInfo => ({
  ticketId: 'ticket-1',
  revision: 7,
  status: 'pending_subsystem',
  currentNode: 'debugging',
  canEdit: true,
  state: { draft: { values: {}, files: {} }, done: [], visits: [] },
  fields: {
    values: { operatorInfo },
    subsystems: [],
    source: {},
  },
});

test('只读调试视图显示已保存运营方且没有输入或保存按钮', () => {
  const loaded = loadComponent({}, {}, { success() {}, error() {} });
  const html = renderToStaticMarkup(React.createElement(loaded.Component, {
    ticketId: 'ticket-1',
    document: document('原运营方'),
    canEdit: false,
    disabled: false,
    onSaved() {},
    onDirtyChange() {},
    onSavingChange() {},
    reload: async () => null,
  }));
  assert.match(html, /原运营方/);
  assert.doesNotMatch(html, /<input|保存运营方/);
});

test('当前调试人空值可编辑，未修改时保存禁用', () => {
  const loaded = loadComponent({}, {}, { success() {}, error() {} });
  const html = renderToStaticMarkup(React.createElement(loaded.Component, {
    ticketId: 'ticket-1',
    document: document(''),
    canEdit: true,
    disabled: false,
    onSaved() {},
    onDirtyChange() {},
    onSavingChange() {},
    reload: async () => null,
  }));
  assert.match(html, /<input/);
  assert.match(html, /placeholder="请填写运营方\/管理方"/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>保存运营方<\/button>/);
});

test('保存使用专用PUT和开始修改时revision，并刷新各工单详情缓存', async () => {
  const requests = [], invalidations = [], savedDocuments = [], toasts = [];
  const saved = { ...document('新运营方'), revision: 8 };
  const hookState = { ref: { current: null }, value: undefined };
  const loaded = loadComponent({
    put: async (...args) => {
      requests.push(args);
      return { data: saved };
    },
  }, {
    invalidateQueries: async query => invalidations.push(query.queryKey),
  }, {
    success: message => toasts.push(message),
    error: message => toasts.push(message),
  }, hookState);
  renderToStaticMarkup(React.createElement(loaded.Component, {
    ticketId: 'ticket-1',
    document: document(''),
    canEdit: true,
    disabled: false,
    onSaved: value => savedDocuments.push(value),
    onDirtyChange() {},
    onSavingChange() {},
    reload: async () => null,
  }));
  assert.equal(requests.length, 0, '渲染不应发起保存');
  loaded.inputs[0].onChange({ target: { value: '新运营方' } });
  renderToStaticMarkup(React.createElement(loaded.Component, {
    ticketId: 'ticket-1',
    document: { ...document('其他人并发修改'), revision: 8 },
    canEdit: true,
    disabled: false,
    onSaved: value => savedDocuments.push(value),
    onDirtyChange() {},
    onSavingChange() {},
    reload: async () => null,
  }));
  await loaded.mutationOptions.mutationFn();
  assert.equal(requests[0][0], '/api/delivery-migrated/debugging/tickets/ticket-1/operator-info');
  assert.deepEqual(requests[0][1], { revision: 7, value: '新运营方' });
  await loaded.mutationOptions.onSuccess(saved);
  assert.deepEqual(savedDocuments, [saved]);
  assert.ok(invalidations.some(key => key[0] === 'ticket' && key[1] === 'ticket-1'));
  assert.ok(invalidations.some(key => key[0] === 'provider-assignment-details'));
  assert.ok(invalidations.some(key => key[0] === 'association-ticket'));
  assert.deepEqual(toasts, ['运营方/管理方已保存']);
});
