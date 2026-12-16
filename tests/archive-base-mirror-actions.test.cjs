require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter } = require('react-router-dom');
const root = path.resolve(__dirname, '..');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  if (name.startsWith('@client/')) name = path.join(root, 'client', name.slice(8));
  if (name.startsWith('@/')) name = path.join(root, 'client/src', name.slice(2));
  return resolve.call(this, name, parent, ...rest);
};
require.extensions['.tsx'] = function (mod, file) {
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, file);
};

const rows = {
  providers: [
    { id: 'sql-provider-mirror', providerNo: 'BASE-recFormalProvider' },
    { id: 'local-provider', providerNo: 'PRV-202612-001', status: 'active' },
  ],
  staffs: [
    { id: 'sql-staff-mirror', staffNo: 'BASE-recFormalStaff' },
    { id: 'local-staff', staffNo: 'STF-202612-001', status: 'active' },
  ],
};
const load = Module._load;
Module._load = function (id, parent, ...rest) {
  if (id === '@tanstack/react-query') return {
    useQuery: options => ({ data: { items: rows[options.queryKey[1]] || [], total: 2 } }),
    useQueryClient: () => ({ invalidateQueries() {} }),
    useMutation: () => ({ isPending: false, mutate() {} }),
  };
  if (id === '@lark-apaas/client-toolkit/utils/getAxiosForBackend') return { axiosForBackend: {} };
  if (id === '@lark-apaas/client-toolkit/antd-table') return {
    Table: props => React.createElement('section', null, props.dataSource.map(row =>
      React.createElement('article', { key: row.id, 'data-row': row.id },
        props.columns.find(column => column.key === 'action').render(null, row)))),
  };
  return load.call(this, id, parent, ...rest);
};

const { ProvidersSection } = require('../client/src/delivery/legacy/pages/archives/ProvidersSection.tsx');
const { StaffsSection } = require('../client/src/delivery/legacy/pages/archives/StaffsSection.tsx');

for (const entry of [
  { Component: ProvidersSection, kind: 'provider', entity: 'providers', record: 'recFormalProvider', create: '新建服务商' },
  { Component: StaffsSection, kind: 'staff', entity: 'staff', record: 'recFormalStaff', create: '新建人员' },
]) {
  test(`${entry.entity} 真实列表组件为镜像显示正式链接，为本地历史记录保留编辑和启停`, () => {
    const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(entry.Component)));
    const mirror = html.match(new RegExp('<article data-row="sql-' + entry.kind + '-mirror">([\\s\\S]*?)</article>'))[1];
    const local = html.match(new RegExp('<article data-row="local-' + entry.kind + '">([\\s\\S]*?)</article>'))[1];
    assert.match(mirror, new RegExp('href="/directory/' + entry.entity + '/' + entry.record + '"'));
    assert.match(mirror, /正式档案/);
    assert.doesNotMatch(mirror, /编辑|停用|启用/);
    assert.match(local, /编辑/);
    assert.match(local, /停用/);
    assert.doesNotMatch(local, /正式档案/);
    assert.match(html, new RegExp(entry.create));
  });
}
