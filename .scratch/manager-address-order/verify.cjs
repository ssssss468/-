const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const managerName = '地址匹配负责人';
const address = '广东省佛山市禅城区现场服务地址';
const wrap = props => React.createElement('div', { className: props.className }, props.children);
const labelField = ({ label, value, children, className }) =>
  React.createElement('div', { className, 'data-field': label },
    React.createElement('p', null, label), React.createElement('div', null, value ?? children));

function section(file, label) {
  const source = read(file);
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let matched;
  function visit(node) {
    if (ts.isJsxText(node) && node.text.trim() === label) {
      let element = node.parent;
      while (element && (!ts.isJsxElement(element) ||
        !['section', 'Card'].includes(element.openingElement.tagName.getText(tree)))) {
        element = element.parent;
      }
      matched = element.getText(tree);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert(matched, label + ' section missing');
  return matched;
}

const base = {
  React,
  document: { values: { serviceAddress: address, province: '广东省', city: '佛山市', district: '禅城区', longitude: 113, latitude: 23, acceptanceFiles: [] }, projectManagerName: managerName },
  editing: false,
  addressEdited: false,
  resolved: { province: '广东省', city: '佛山市', district: '禅城区', longitude: 113, latitude: 23 },
  resolving: false,
  resolveError: '',
  manager: { data: { staffName: managerName }, isFetching: false, isError: false },
  form: { control: {} },
  save: { isPending: false },
  create: { isPending: false },
  read: (label, value) => labelField({ label, value }),
  text: (field, label) => labelField({ label, value: '联系人值' }),
  input: (field, label) => labelField({ label, value: '联系人值' }),
  FormField: props => props.render({ field: { value: address, onChange() {} } }),
  FormItem: wrap,
  FormControl: wrap,
  FormMessage: () => null,
  FormLabel: props => React.createElement('label', null, props.children),
  Input: props => React.createElement('input', { ...props, readOnly: true, onChange: undefined }),
  Button: props => React.createElement('button', { ...props, onClick: undefined }),
  Skeleton: () => React.createElement('span', null, '正在匹配负责人'),
  ReadField: labelField,
  Card: wrap,
  CardHeader: wrap,
  CardTitle: wrap,
  CardContent: wrap,
  getErrorMessage: () => '服务网格匹配失败',
};

function renderSection(jsx, context) {
  const compiled = ts.transpileModule('const result = ' + jsx + ';', {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const node = new Function('context', 'with(context) { ' + compiled + ' return result; }')(context);
  return renderToStaticMarkup(node);
}

function load(file) {
  const full = path.join(root, file);
  const mod = new Module(full, module);
  mod.paths = Module._nodeModulePaths(root);
  const original = mod.require.bind(mod);
  mod.require = name => {
    if (name === 'react/jsx-runtime' || name === 'react') return original(name);
    if (name.endsWith('/format')) return { formatDateTime: value => value };
    if (name.startsWith('@/components')) return {
      Card: wrap, CardHeader: wrap, CardTitle: wrap, CardContent: wrap,
    };
    if (name.includes('debug-mode')) return { debugModeLabel: () => '需调试' };
    if (name.includes('delivery-fields')) return { ACCEPTANCE_REQUIREMENT_LABELS: { online: '线上验收' } };
    if (name.includes('api.interface')) return { DELIVERY_NODE_LABELS: { debugging: '调试' }, getTicketStatusLabel: () => '待调试' };
    if (name.includes('BriefingFile')) return { briefingFile: () => '' };
    if (name.includes('UserDisplay') || name.includes('user-display')) return { UserDisplay: () => null };
    if (name.includes('UniversalLink')) return { UniversalLink: () => null };
    if (name.includes('TicketAttachment')) return { TicketAttachment: () => null };
    if (name.endsWith('/utils')) return { formatDateTime: value => value };
    return original(name);
  };
  mod._compile(ts.transpileModule(read(file), { compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText, full);
  return mod.exports.default;
}

const samples = [];
const create = section('client/src/delivery/legacy/pages/tickets/DeliveryCreateDialog.tsx', '服务信息');
const detail = section('client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx', '服务信息');
samples.push(['PC新建', renderSection(create, base)]);
samples.push(['PC新建匹配中', renderSection(create, { ...base, manager: { isFetching: true } })]);
samples.push(['PC新建无匹配', renderSection(create, { ...base, manager: { data: {} } })]);
samples.push(['PC详情', renderSection(detail, base)]);
samples.push(['PC编辑', renderSection(detail, { ...base, editing: true, addressEdited: true })]);
samples.push(['PC编辑匹配失败', renderSection(detail, { ...base, editing: true, addressEdited: true, manager: { isError: true } })]);

const ReadonlyFields = load('client/src/delivery/DeliveryReadonlyFields.tsx');
samples.push(['服务商确认详情', renderToStaticMarkup(React.createElement(ReadonlyFields, {
  document: {
    projectId: '', projectName: '隔离验收项目', contractNo: '', projectManagerName: managerName,
    source: { serviceLevel: '', salesName: '', salesUserId: '', acceptanceRequirement: '' },
    needConstruction: null, debugMode: 'onsite', materialRows: [],
    values: base.document.values,
  },
}))]);
const Work = load('client/src/delivery/legacy/pages/m/components/WorkInfoDetails.tsx');
const work = { ticketNo: 'SC-验证', projectName: '项目', serviceAddress: address, context: { currentNode: 'debugging' }, info: { projectManagerName: managerName } };
for (const compact of [false, true]) samples.push([compact ? 'H5折叠详情' : 'H5整单详情',
  renderToStaticMarkup(React.createElement(Work, { work, compact }))]);

const mobile = read('client/public/mobile-delivery-home.html');
assert.equal((mobile.match(/id="fManager"/g) ?? []).length, 1);
assert(mobile.indexOf('id="fAddress"') < mobile.indexOf('id="fManager"'));
assert(mobile.indexOf('id="fManager"') < mobile.indexOf('id="fContact"'));
assert(mobile.indexOf("['详细地址', t.address]") < mobile.indexOf("['项目负责人', t.manager]"));
assert(mobile.indexOf("['项目负责人', t.manager]") < mobile.indexOf("['车场联系人', t.contact]"));
samples.push(['H5新建', mobile.slice(mobile.indexOf('<div class="group-title">服务信息'), mobile.indexOf('<div class="submit-bar">'))]);
const association = read('client/src/delivery/ProjectAssociationPage.tsx');
const start = association.indexOf('<InfoField label="服务地址"');
const end = association.indexOf('<InfoField label="车场联系人"', start);
samples.push(['项目关联详情', '<div class="grid sm:grid-cols-2">' +
  renderSection('<>' + association.slice(start, end) + '</>', {
    React, InfoField: labelField, detail: { data: { serviceAddress: address, projectManager: managerName } },
  }) + '</div>']);

for (const [name, markup] of samples) {
  const addressAt = Math.max(markup.indexOf('服务地址'), markup.indexOf('详细地址'));
  const managerAt = markup.indexOf('项目负责人');
  assert(addressAt >= 0 && managerAt > addressAt, name);
}
assert(samples.find(([name]) => name === 'PC编辑匹配失败')[1].includes('服务网格匹配失败'));
const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font:16px system-ui;margin:16px}article{border:1px solid #ccd;padding:16px;margin-bottom:20px}input{box-sizing:border-box;max-width:100%}.grid{display:grid;gap:16px}[class*="space-y"]>div{margin-bottom:8px}@media(min-width:640px){.sm\\:grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.sm\\:col-span-2{grid-column:span 2}}.field{margin:16px 0}.geo-row{display:flex}.geo-row .control{flex:1}</style>` +
  samples.map(([name, markup]) => `<article data-case="${name}"><h2>${name}</h2>${markup}</article>`).join('');
fs.writeFileSync(path.join(__dirname, 'preview.html'), html);
console.log('PASS: 11 real JSX/static HTML presentations, manager values and address-first ordering');
