const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { MemoryRouter } = require('react-router-dom');
// Optional source root allows read-only validation of the integrated checkout.
// Never copy an older product component into that checkout to run this test.
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const cache = new Map();
global.window = { location: { origin: 'https://isolated.example' } };
function load(file) {
  file = ['', '.ts', '.tsx', '.js'].map(ext => file + ext).find(p => fs.existsSync(p) && fs.statSync(p).isFile());
  assert(file, 'Local module must resolve');
  if (cache.has(file)) return cache.get(file).exports;
  const mod = new Module(file, module);
  cache.set(file, mod);
  mod.paths = Module._nodeModulePaths(root);
  mod.require = name => {
    // Replace only the platform navigation boundary; keep the actual details,
    // attachment, projection, schema and formatting components under test.
    if (name === '@lark-apaas/client-toolkit/components/UniversalLink') {
      return { UniversalLink: ({ to, children, ...props }) => React.createElement('a', { ...props, href: to }, children) };
    }
    if (name.startsWith('@shared/')) return load(path.join(root, 'shared', name.slice(8)));
    if (name.startsWith('@client/')) return load(path.join(root, 'client', name.slice(8)));
    if (name.startsWith('@/')) return load(path.join(root, 'client/src', name.slice(2)));
    if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name));
    return require(name);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, file);
  return mod.exports;
}
const { mobileWorkInfo } = load(path.join(root, 'server/modules/delivery/legacy/modules/ticket/mobile-work.info'));
const { mobileTasks } = load(path.join(root, 'server/modules/delivery/legacy/modules/ticket/mobile-work.tasks'));
const { readDeliveryFieldValues } = load(path.join(root, 'shared/delivery-source/delivery-fields'));
const { buildDeliveryReadonlyDetails } = load(path.join(root, 'shared/delivery-source/readonly-details'));
const WorkInfoDetails = load(path.join(root, 'client/src/delivery/legacy/pages/m/components/WorkInfoDetails')).default;
const ReadonlyDetails = load(path.join(root, 'client/src/delivery/DeliveryReadonlyDetails')).default;
let checks = 0;
function check(name, fn) { fn(); checks++; console.log(`PASS ${name}`); }
const doc = {
  values: readDeliveryFieldValues({
    serviceAddress: '广东省很长的现场地址'.repeat(20),
    parkingContact: '现场联系人姓名', parkingContactPhone: '前台转 812 / 工作日联系',
    operatorInfo: '运营管理方', constructionStaffId: '11111111-1111-4111-8111-111111111111',
    plannedConstructionStart: '2026-12-17T00:00:00Z',
    constructionChecklistUrl: 'https://files.example/checklist.pdf',
    constructionProjectList: '施工交底文件', constructionProjectListUrl: 'https://files.example/briefing.pdf',
    debugProjectList: '历史文件名',
    acceptanceFiles: [{ name: '受限验收文件', url: 'https://files.example/acceptance.pdf', filePath: 'isolated/acceptance.pdf' }],
  }),
  projectId: 'project-id', projectName: '当前项目',
  projectManagerName: '项目负责人姓名', contractNo: 'AKE-X202612-125',
  needConstruction: true, debugMode: 'onsite',
  source: { salesName: '销售员真实姓名', serviceLevel: 'SLA-A', acceptanceRequirement: null },
  providerStaffNames: { constructionStaffName: '施工姓名', debugStaffName: '调试姓名', assistDebugStaffName: '协助姓名' },
  materialRows: [
    { serviceMaterialCode: 'MAT-001', materialList: '第一份完整物料'.repeat(30) },
    { serviceMaterialCode: 'MAT-002', materialList: '第二份物料' },
  ],
  subsystems: [{ id: 'sub-private-id', number: 'SUB-2026-001', name: '正式子系统', parkcode: 'PARK-2026', sourceParkcode: 'UNVERIFIED-CODE', systemSoftware: '软件' }],
};
const row = { ticketNo: 'SC-TEST', title: '测试标题', currentNode: 'acceptance', status: 'completed', acceptAt: new Date('2026-12-16T04:00:00Z') };
doc.readonlyDetails = buildDeliveryReadonlyDetails(doc, {
  ticketNo: row.ticketNo, title: row.title, createdAt: '2026-12-16T00:00:00Z',
  status: row.status, currentNode: row.currentNode, contractName: '完整销售合同名称',
});
const names = new Map([['11111111-1111-4111-8111-111111111111', '施工姓名']]);
const info = mobileWorkInfo(row, doc, names, { canViewAcceptanceFiles: false });
const work = { ticketNo: row.ticketNo, createdAt: '2026-12-16T00:00:00Z', projectName: doc.projectName,
  serviceAddress: doc.values.serviceAddress, context: row, info };
const render = (data = work, compact = false) => renderToStaticMarkup(
  React.createElement(MemoryRouter, null, React.createElement(WorkInfoDetails, { work: data, compact })),
);
const html = render();
check('projection preserves full shared model', () => assert.strictEqual(info.readonlyDetails, doc.readonlyDetails));
check('contract number, contract name and resolved sales name rendered', () => {
  for (const text of ['销售合同', 'AKE-X202612-125', '完整销售合同名称', '销售员真实姓名']) assert(html.includes(text), text);
});
check('all material rows and full descriptions rendered', () => {
  for (const item of doc.materialRows) { assert(html.includes(item.serviceMaterialCode)); assert(html.includes(item.materialList)); }
});
check('contact and phone independent, service fields ordered', () => {
  const labels = ['服务地址', '项目负责人', '运营方/管理方', '现场联系人', '现场联系人联系方式'];
  const positions = labels.map(label => html.indexOf(`data-detail-field="${label}"`));
  assert(positions.every((position, index) => position >= 0 && (!index || position > positions[index - 1])));
  assert(html.includes('前台转 812 / 工作日联系'));
});
function assertSubsystemCodes(subsystems, formalCode, sourceCode) {
  const details = buildDeliveryReadonlyDetails({ ...doc, subsystems });
  const field = details.sections.flatMap(section => section.fields).find(item => item.key === 'subsystems');
  assert(field?.items?.length, 'Subsystem details must include the visible code labels');
  const text = field.items[0].text;
  const lines = text.split(/\r?\n/);
  const formalLine = lines.find(line => line.startsWith('正式ParkCode：'));
  assert.equal(formalLine, `正式ParkCode：${formalCode || '未取得'}`, 'Formal line must use only the formal code or its explicit empty state');
  assert(!formalLine.includes(sourceCode), 'Source code must never replace the formal code');
  assert(lines.some(line => /来源ParkCode[（(]待核实[）)]/.test(line) && line.includes(sourceCode)),
    'Source code must remain visible on its own line, explicitly marked unverified');
  const output = render({ ...work, info: { ...info, readonlyDetails: details } });
  assert(output.includes(sourceCode), 'The actual shared component must render the source code');
  assert(output.includes('来源ParkCode（待核实）'), 'Rendered source code must retain its unverified label');
  return output;
}
check('different formal and source codes remain distinct and visible without internal IDs', () => {
  assert(html.includes('正式子系统')); assert(html.includes('PARK-2026'));
  assertSubsystemCodes(doc.subsystems, 'PARK-2026', 'UNVERIFIED-CODE');
  for (const text of ['11111111-1111-4111-8111-111111111111', 'sub-private-id']) assert(!html.includes(text));
});
check('source-only code stays unverified while the formal code remains empty', () => {
  assertSubsystemCodes([{ ...doc.subsystems[0], parkcode: null, sourceParkcode: 'SOURCE-ONLY-2026' }], null, 'SOURCE-ONLY-2026');
});
check('formal-only subsystem does not invent a source code', () => {
  const details = buildDeliveryReadonlyDetails({ ...doc, subsystems: [{ ...doc.subsystems[0], sourceParkcode: null }] });
  const output = render({ ...work, info: { ...info, readonlyDetails: details } });
  assert(output.includes('PARK-2026')); assert(!output.includes('UNVERIFIED-CODE'));
  assert(!output.includes('来源ParkCode（待核实）'));
});
check('shared links and historical names retained', () => {
  assert(html.includes('href="https://files.example/checklist.pdf"'));
  assert(html.includes('href="https://files.example/briefing.pdf"'));
  assert(html.includes('历史文件名'));
});
check('compact removes four existing outer summary fields and preserves other details', () => {
  const compact = render(work, true);
  for (const label of ['工单号', '项目名称', '服务地址', '预期施工开始时间']) {
    assert(!compact.includes(`data-detail-field="${label}"`), label);
    assert(html.includes(`data-detail-field="${label}"`), `Full details must retain ${label}`);
  }
  assert(compact.includes('data-detail-field="工单标题"')); assert(compact.includes('AKE-X202612-125'));
});
check('empty optional rows stay hidden while required empty values remain visible', () => {
  const emptyDoc = { ...doc, values: readDeliveryFieldValues({}), source: { ...doc.source, serviceLevel: '' }, providerStaffNames: {},
    projectManagerName: null, subsystems: [] };
  emptyDoc.readonlyDetails = buildDeliveryReadonlyDetails(emptyDoc, { title: row.title });
  const output = render({ ...work, info: mobileWorkInfo(row, emptyDoc, new Map(), { canViewAcceptanceFiles: false }) });
  for (const label of ['运营方/管理方', '服务等级', '创建时间', '预期施工开始时间', '预期施工结束时间',
    '施工服务商', '调试服务商', '协助调试服务商', '施工清单', '施工交底资料', '调试交底资料', '关联子系统']) {
    assert(!output.includes(`data-detail-field="${label}"`), label);
  }
  for (const label of ['现场联系人', '现场联系人联系方式', '项目负责人']) {
    assert(output.includes(`data-detail-field="${label}"`), label);
  }
  assert(output.includes('—')); assert(output.includes('暂无') || output.includes('已提交记录'));
});
check('ordinary task details keep project text without introducing management-only navigation', () => {
  assert(!html.includes('href="/delivery/projects/project-id"'), 'Ordinary task details must not introduce management-only project navigation');
  for (const route of ['javascript:alert(1)', '//outside.example/path', '/delivery/projects/../admin', '/tickets/delivery']) {
    const details = { version: 1, sections: [{ key: 'summary', title: '工单摘要',
      fields: [{ key: 'projectName', label: '项目名称', value: '测试项目', items: [{ text: '测试项目', route }] }] }], materialRows: [] };
    const output = renderToStaticMarkup(React.createElement(MemoryRouter, null,
      React.createElement(ReadonlyDetails, { details, allowProjectNavigation: true })));
    assert(!output.includes('<a '), route);
    assert(output.includes('测试项目'));
  }
});
check('records retained while acceptance file permission remains denied', () => {
  assert(html.includes('已提交记录')); assert(html.includes('验收提交'));
  assert(!html.includes('受限验收文件')); assert(!html.includes('acceptance.pdf'));
  assert.deepEqual(info.records[0].files, []);
});
check('authorized acceptance records still render actual attachment', () => {
  const allowed = mobileWorkInfo(row, doc, names, { canViewAcceptanceFiles: true });
  const output = render({ ...work, info: allowed });
  assert(output.includes('受限验收文件')); assert(output.includes('href="https://files.example/acceptance.pdf"'));
});
check('mobile wrapping constraints preserve complete long text', () => {
  assert(html.includes(doc.values.serviceAddress)); assert(html.includes('[overflow-wrap:anywhere]'));
  assert(html.includes('table-fixed')); assert(html.includes('whitespace-pre-wrap'));
});
check('no record and legacy projection remain compatible with unified empty value', () => {
  const legacy = mobileWorkInfo(row, { ...doc, readonlyDetails: undefined }, names, { canViewAcceptanceFiles: false });
  const output = render({ ...work, projectName: null, info: { ...legacy, records: [] } });
  assert(output.includes('尚未关联项目')); assert(output.includes('暂无已提交记录'));
  assert(output.includes('施工姓名')); assert(output.includes('现场联系人姓名')); assert(output.includes('—'));
  assert(!output.includes('待来源系统回填')); assert(!output.includes('11111111-1111-4111-8111-111111111111'));
  assert(render({ ...work, info: undefined }).includes('—'));
});
check('read-only rendering adds no controls or privileged navigation', () => {
  assert(!/<(?:button|input|textarea|select)\b/.test(html));
  assert(!html.includes('/tickets/delivery')); assert(!html.includes('javascript:'));
});
check('same shared component remains used by main and assist pages', () => {
  for (const file of ['client/src/delivery/DebuggingAssistAssignmentPage.tsx', 'client/src/delivery/legacy/pages/m/MyWorkPage.tsx']) {
    assert(fs.readFileSync(path.join(root, file), 'utf8').includes('<WorkInfoDetails'));
  }
  const controller = fs.readFileSync(path.join(root, 'server/modules/delivery/legacy/modules/ticket/mobile-work.controller.ts'), 'utf8');
  assert(controller.indexOf("throw new ForbiddenException('未获分配本工单任务')") < controller.indexOf('const doc = await this.fields.get(id)'));
});
check('real task selection keeps main, assist, unrelated and pending boundaries', () => {
  const mainId = '22222222-2222-4222-8222-222222222222';
  const assistId = '33333333-3333-4333-8333-333333333333';
  const taskRow = { ...row, ticketType: 'delivery', projectId: 'project-id', currentNode: 'debugging',
    status: 'processing', dispatchMode: 'onsite', needConstruction: true,
    deliveryFields: { ...doc.values, debugStaffId: mainId, assistDebugStaffId: assistId } };
  assert.deepEqual(mobileTasks(taskRow, mainId).map(t => t.label), ['调试任务']);
  assert.deepEqual(mobileTasks(taskRow, assistId).map(t => t.label), ['协助调试任务（本人工时）']);
  assert.deepEqual(mobileTasks(taskRow, 'unrelated'), []);
  assert.deepEqual(mobileTasks(taskRow, ''), []);
  assert.deepEqual(mobileTasks({ ...taskRow, status: 'pending_project' }, assistId), []);
});
console.log(`${checks} checks passed (real React server rendering and real mobile projection; no network or production writes).`);
