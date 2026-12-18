require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
const { SOFTWARE_SYSTEM_OPTIONS, SOFTWARE_TYPES_BY_SYSTEM, SOLUTION_OPTIONS } = require('../shared/subsystem-management.ts');
const storage = new Map();
global.sessionStorage = {
  getItem: key => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.delete(key),
};
const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  if (name.startsWith('@/')) name = path.join(root, 'client/src', name.slice(2));
  return resolve.call(this, name, parent, ...rest);
};
require.extensions['.tsx'] = (mod, file) => mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
}).outputText, file);
const options = {
  projects: [{ id: 'recProject', name: '本单正式项目' }], softwareSystems: SOFTWARE_SYSTEM_OPTIONS,
  softwareTypes: SOFTWARE_TYPES_BY_SYSTEM, solutions: SOLUTION_OPTIONS, solutionOptions: SOLUTION_OPTIONS,
  providers: [], staff: [], projectFields: [], hasMore: false,
};
const load = Module._load;
Module._load = function (name, parent, ...rest) {
  if (name === '@tanstack/react-query') return {
    useQuery: () => ({ data: options }),
    useInfiniteQuery: () => ({ data: { pages: [options] } }),
    useQueryClient: () => ({ invalidateQueries: async () => {} }),
    useMutation: () => ({ isPending: false, mutate() {}, reset() {} }),
  };
  if (name === '@lark-apaas/client-toolkit/utils/getAxiosForBackend') return { axiosForBackend: {} };
  if (name.endsWith('/ui/dialog')) return new Proxy({}, {
    get: (_target, key) => key === '__esModule' ? false : props => React.createElement('section', null, props.children),
  });
  return load.call(this, name, parent, ...rest);
};
const { GridAssociationCreate } = require('../client/src/delivery/GridAssociationCreate.tsx');
const render = () => renderToStaticMarkup(React.createElement(GridAssociationCreate, {
  ticketId: 'ticket', revision: 2, kind: 'subsystem', projectRecordId: 'recProject', onCreated() {}, onCancel() {},
}));

test('工单实际创建组件展示固定项目、子系统名称、服务地址和软件系统字段', () => {
  storage.clear();
  const html = render();
  assert.match(html, /本单正式项目/);
  assert.match(html, /子系统名称/);
  assert.match(html, /服务地址/);
  assert.match(html, /经度/);
  assert.match(html, /纬度/);
  assert.match(html, /软件系统/);
  assert.doesNotMatch(html, /id="grid-create-name"|type="checkbox"/);
  assert.doesNotMatch(html, /解决方案标签 \*/);
  assert.doesNotMatch(html, /搜索所属项目/);
});

test('旧暂存请求保留恢复入口，不显示可另建的新版表单', () => {
  storage.set('ais-grid-creation:ticket:subsystem:recProject', JSON.stringify({
    requestId: '00000000-0000-4000-8000-000000000018', name: '旧请求名称', softwareType: 'ACMS',
    solutionTags: ['出入口'], remark: '',
  }));
  const html = render();
  assert.match(html, /旧请求名称/);
  assert.match(html, /恢复旧请求/);
  assert.doesNotMatch(html, /subsystem-create-form/);
});
