const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '..');
function load(relative, replacements = {}) {
  const filename = path.join(root, relative);
  const mod = new Module(filename, module);
  mod.paths = Module._nodeModulePaths(root);
  const native = mod.require.bind(mod);
  mod.require = id => Object.hasOwn(replacements, id) ? replacements[id] : native(id);
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  return mod.exports;
}
const identity = load('shared/subsystem-display.ts');
const ParkCodes = load('client/src/delivery/SubsystemParkCodeList.tsx', {
  '@shared/subsystem-display': identity,
}).default;
const record = (id, number) => ({
  id, name: '旧名称保持原样',
  values: { '子系统编号': number, '软件系统': '停车收费系统', '软件类型': 'ACMS' },
  labels: { '所属项目': ['同一个项目'] },
});

test('同项目同软件两条记录用独立编号展示但保留原ID和名称', () => {
  const first = record('recFirst', 'SYS-202612-000001');
  const second = record('recSecond', 'SYS-202612-000002');
  const original = structuredClone([first, second]);
  assert.equal(identity.subsystemRecordLabel(first), 'SYS-202612-000001 · 同一个项目 · ACMS');
  assert.equal(identity.subsystemRecordLabel(second), 'SYS-202612-000002 · 同一个项目 · ACMS');
  assert.notEqual(identity.subsystemRecordLabel(first), identity.subsystemRecordLabel(second));
  assert.deepEqual([first, second], original);
});

test('尚未分号的历史记录明确待补，原标识尾部可区分且不伪造编号', () => {
  const first = record('recHistoryAAAAAA', '');
  const second = record('recHistoryBBBBBB', '');
  assert.match(identity.subsystemRecordLabel(first), /编号待补（AAAAAA）/);
  assert.match(identity.subsystemRecordLabel(second), /编号待补（BBBBBB）/);
  assert.doesNotMatch(identity.subsystemRecordLabel(first), /SYS-/);
});

test('整单和手机共用ParkCode展示同时保留编号、软件分类和历史值', () => {
  const html = renderToStaticMarkup(React.createElement(ParkCodes, { items: [
    { id: 'base:recFirst', number: 'SYS-202612-000001', name: '历史名称',
      softwareSystem: '停车收费系统', systemSoftware: 'ACMS', parkcode: 'FORMAL-A', sourceParkcode: 'OLD-A' },
    { id: 'base:recSecond', number: 'SYS-202612-000002', name: '历史名称',
      softwareSystem: '停车收费系统', systemSoftware: 'ACMS', parkcode: null },
  ] }));
  for (const expected of ['SYS-202612-000001', 'SYS-202612-000002', '停车收费系统', 'ACMS', 'FORMAL-A', 'OLD-A', '待核实', '未取得', '历史记录名称']) {
    assert.ok(html.includes(expected), expected);
  }
  assert.equal((html.match(/<li /g) ?? []).length, 2);
});

test('历史记录无编号和当前无关联各自明确展示', () => {
  const legacy = renderToStaticMarkup(React.createElement(ParkCodes, { items: [
    { id: 'base:recLegacy', name: '旧名称', parkcode: null },
  ] }));
  assert.match(legacy, /编号待补/);
  assert.match(legacy, /旧名称/);
  const empty = renderToStaticMarkup(React.createElement(ParkCodes, { items: [] }));
  assert.match(empty, /尚未关联子系统/);
});
