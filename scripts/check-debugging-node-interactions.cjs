const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');
const React = require(root + '/node_modules/react');
const { renderToStaticMarkup } = require(root + '/node_modules/react-dom/server');
const cache = new Map();
function shared(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const m = new Module(file, module);
  cache.set(file, m);
  m.paths = Module._nodeModulePaths(root);
  const req = m.require.bind(m);
  m.require = id => id.startsWith('.')
    ? shared(path.resolve(path.dirname(file), id) + '.ts') : req(id);
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, file);
  return m.exports;
}
const debugging = shared(root + '/shared/delivery-source/debugging-execution.ts');
const rules = shared(root + '/shared/delivery-source/task-submit-validation.ts');
const file = { name: '施工清单.pdf', url: 'https://example.com/checklist', filePath: 'construction/id/checklist.pdf' };
const external = { constructionInternal: false, checklistStatus: 'legacy', files: [] };
const noConstruction = { ...external, checklistStatus: 'not_applicable' };
const internal = { ...external, constructionInternal: true };
const normal = { values: { equipmentConsistent: '一致', constructionResult: '合格' }, files: {} };
const inspectionErrors = (draft, context = external) => debugging.debuggingTaskErrors('inspection', draft, [], null, context);
assert.deepEqual(inspectionErrors(normal), []);
assert(inspectionErrors({ values: {}, files: {} }).includes('设备清单是否一致选项'));
assert(!inspectionErrors({ values: {}, files: {} }).includes('异常说明'));
const mismatch = { values: { equipmentConsistent: '不一致', constructionResult: '非我司施工不合格', inconsistentNote: ' ', abnormalNote: '\t' }, files: {} };
assert(inspectionErrors(mismatch).includes('不一致说明'));
assert(inspectionErrors(mismatch).includes('异常说明'));
const explained = { ...mismatch, values: { ...mismatch.values, inconsistentNote: '现场设备数量增加', abnormalNote: '整改接线' } };
assert.deepEqual(inspectionErrors(explained), []);
const ourFailure = { ...explained, values: { ...explained.values, constructionResult: '我司施工不合格' } };
assert(inspectionErrors(ourFailure).includes('施工结果选项'));
assert.deepEqual(inspectionErrors(ourFailure, internal), []);
assert(inspectionErrors(normal, { ...internal, checklistStatus: 'missing' }).some(e => e.includes('上传施工检查清单')));
assert(inspectionErrors(normal, { ...internal, checklistStatus: 'unavailable' }).some(e => e.includes('读取失败')));
assert(inspectionErrors(normal, { ...internal, checklistStatus: 'available' }).some(e => e.includes('上传施工检查清单')));
assert.deepEqual(inspectionErrors(normal, { ...internal, checklistStatus: 'available', files: [file] }), []);
assert.deepEqual(inspectionErrors(normal, { ...internal, checklistStatus: 'legacy' }), []);
const deviceDraft = { values: { 'subsystem:a': '通道已调通' }, files: { debugInspection: [file] } };
assert.notEqual(debugging.debugTaskData('devices', deviceDraft), debugging.debugTaskData('devices', { ...deviceDraft, values: { 'subsystem:a': '通道未调通' } }));
assert.equal(debugging.debugTaskData('inspection', normal), debugging.debugTaskData('inspection', { ...normal, values: { ...normal.values, inconsistentNote: '旧说明', abnormalNote: '旧异常' } }));
const training = { values: { trainingStart: '2026-12-15T08:00', trainingEnd: '2026-12-15T09:00' }, files: { training: [file] } };
assert.deepEqual(debugging.debuggingTaskErrors('training', training, []), []);
assert(debugging.debuggingTaskErrors('training', { ...training, values: { ...training.values, trainingEnd: training.values.trainingStart } }, []).includes('培训结束时间须晚于开始时间'));
assert(debugging.debuggingTaskErrors('training', { ...training, files: { training: [file, file] } }, []).includes('客户签字培训记录须为1份'));

const panelFile = root + '/client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel.tsx';
function render(task, draft, context = external, options = {}) {
  const { readOnly = false, debugMode = 'onsite', subsystems = [], signed = true } = options;
  const doc = {
    ticketId: 'id', revision: 0, canEdit: !readOnly, status: 'pending_debugging',
    inspectionContext: context,
    fields: { debugMode, values: { subsystemIds: subsystems.map(s => s.id) }, subsystems, source: {acceptanceRequirement:options.acceptanceRequirement} },
    state: debugging.debuggingState.parse({ ...options.state, draft, visits: signed ? [{
      at:'2026-12-16T00:00:00Z',longitude:113,latitude:23,address:'隔离到访',
      staffId:'worker',userId:'worker',departedAt:null,outAt:null,outFile:null,signFile:null,
    }] : [] }),
  };
  const states = [draft, false, 'service', task, false, '', '', ''];
  let index = 0;
  const m = new Module(panelFile, module);
  m.paths = Module._nodeModulePaths(root);
  const req = m.require.bind(m);
  m.require = id => {
    if (id.endsWith('/employee-upload')) return { uploadEmployeeAwareFile: async () => ({}) };
    if (id.endsWith('/employee-links')) return { customerPageUrl: value => value };
    if (id.endsWith('/CustomerEvaluationQr')) return { CustomerEvaluationQr: () => null };
    if (id.endsWith('/DebuggingVisitHistory')) return {DebuggingVisitHistory:()=>null};
    if (id.endsWith('/DebuggingReadinessNotice')) return {DebuggingReadinessNotice:()=>null};
    if (id.endsWith('/DebuggingOperatorInfo')) return {__esModule:true,default:()=>null};
    if (id.endsWith('/amap-checkin')) return {};
    if (id === 'react') return { ...React, useEffect: () => {}, useRef: () => ({ current: false }), useState: initial => [index<states.length?states[index++]:typeof initial==='function'?initial():initial, () => {}] };
    if (id === '@tanstack/react-query') return {
      useQuery: () => ({ data: doc, isLoading: false, refetch: () => {} }),
      useMutation: () => ({ isPending: false, mutate: () => {} }),
      useQueryClient: () => ({}),
    };
    if (id.startsWith('@shared/')) return id.endsWith('/api.interface')
      ? { getTicketStatusLabel: value => value } : shared(root + '/shared/' + id.slice(8) + '.ts');
    if (id.endsWith('/useExecutionGuard')) return { useExecutionGuard: () => {} };
    if (id.endsWith('/SubmissionFeedback')) return { SubmissionFeedback: () => null };
    if (id.endsWith('/NodeCompletionStatus')) return { NodeCompletionStatus: ({complete}) => React.createElement('span',null,complete?'已完成':'未完成') };
    if (id.endsWith('/ui/dialog')) return new Proxy({ Dialog: p => p.open ? React.createElement('div',null,p.children) : null },{get:(target,key)=>target[key]??(p=>React.createElement('div',null,p.children))});
    if (id.includes('/ui/button')) return { Button: p => React.createElement('button', { disabled: p.disabled }, p.children) };
    if (id.includes('/ui/input')) return { Input: p => React.createElement('input', p) };
    if (id.includes('/ui/textarea')) return { Textarea: p => React.createElement('textarea', p) };
    if (id.includes('/ui/image')) return { Image: p => React.createElement('img', p) };
    if (id.includes('TicketAttachment')) return { TicketAttachment: p => React.createElement('a', { href: p.url }, p.name) };
    if (id.includes('api-error')) return { getErrorMessage: () => '' };
    if (id.includes('AppointmentStep')) return { __esModule: true, default: () => null };
    if (id.includes('CheckinAction')) return { CheckinAction: () => null };
    if (id.includes('ArrivalRecord')) return { ArrivalRecord: () => null };
    if (id.includes('SubsystemAssociationPanel')) return { __esModule:true,default:() => null };
    if (id === 'qrcode') return {};
    if (id === 'sonner') return { toast: {} };
    if (id.startsWith('@lark-apaas/')) return {};
    return req(id);
  };
  m._compile(ts.transpileModule(fs.readFileSync(panelFile, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, panelFile);
  return renderToStaticMarkup(React.createElement(m.exports.default, { ticketId: 'id', readOnly }));
}
let html = render('inspection', normal);
assert(html.includes('<option value="">请选择</option>'));
assert(/<option[^>]*>一致<\/option>/.test(html));
assert(/<option[^>]*>不一致<\/option>/.test(html));
assert(!/<option[^>]*>我司施工不合格<\/option>/.test(html));
assert(!render('inspection', explained, noConstruction).includes('施工检查清单'));
assert(!render('inspection', explained, noConstruction).includes('施工结果'));
assert(!render('inspection', explained, noConstruction).includes('异常说明'));
assert.deepEqual(inspectionErrors({values:{equipmentConsistent:'一致'},files:{}},noConstruction),[]);
assert(/<option[^>]*>我司施工不合格<\/option>/.test(render('inspection', normal, internal)));
html = render('inspection', explained, { ...internal, checklistStatus: 'available', files: [file] });
assert(html.includes('请填写现场设备与工单清单不一致的原因'));
assert(html.includes('请填写施工问题及整改措施'));
assert(html.includes('href="https://example.com/checklist"'));
assert(!html.includes('暂未同步勘察清单'));
assert(!render('inspection', { ...normal, values: { ...normal.values, inconsistentNote: '旧说明', abnormalNote: '旧异常' } }, internal, { readOnly: true }).includes('旧说明'));
assert(render('inspection', normal, { ...internal, checklistStatus: 'legacy' }).includes('历史工单未同步施工检查清单'));
assert(render('inspection', normal, { ...internal, checklistStatus: 'unavailable' }).includes('重新读取清单'));
assert(!render('inspection', normal, internal, { debugMode: 'onsite', signed:false }).includes('前往签到后填写资料'));
assert(!render('inspection', normal, internal, { debugMode: 'remote', signed:false }).includes('前往签到后填写资料'));
assert(!render('inspection', normal, external).includes('前往签到后填写资料'));
const subsystems = [
  { id: 'parking', number:'SYS-202612-000001', name: '停车系统', productType: '停车收费系统', parkcode: 'P1', systemSoftware: 'PMS' },
  { id: 'access', number:'SYS-202612-000002', name: '门禁系统', productType: '人行门禁系统', parkcode: '', systemSoftware: 'ACS' },
];
html = render('devices', { values: {}, files: {} }, internal, { subsystems });
assert(html.includes('<strong>SYS-202612-000001</strong>'));
assert(html.includes('<strong>SYS-202612-000002</strong>'));
assert(html.includes('历史记录名称'));
assert(html.includes('车场调试说明'));
assert(html.includes('系统调试说明'));
assert(html.includes('请填写该车场整体调试情况'));
assert(html.includes('请填写该系统整体调试情况'));
assert(html.includes('接口尚未接通'));
assert(!render('inspection', normal, internal, { readOnly: true }).includes('保存进度'));
assert(rules.debuggingSubmitErrors('inspection', normal, { values: { subsystemIds: [] }, subsystems: [] }, null, { ...internal, checklistStatus: 'missing' }).some(e => e.includes('施工检查清单')));
for (const acceptanceRequirement of ['online','offline_ours','offline_customer','none']) {
  for (const readOnly of [false,true]) {
    const view=render('acceptance',normal,external,{acceptanceRequirement,readOnly});
    assert(!view.includes('查看调试客户评价'));
    assert(view.includes('客户评价：'));
    assert(view.includes('完成现场核查、设备调试、客户培训并提交回单后'));
    const waiting=render('acceptance',normal,external,{acceptanceRequirement,readOnly,state:{receiptAt:'2026-12-16T01:00:00Z'}});
    assert(waiting.includes('待客户扫码'));
    const received=render('acceptance',normal,external,{acceptanceRequirement,readOnly,state:{receiptAt:'2026-12-16T01:00:00Z',customerAt:'2026-12-16T02:00:00Z'}});
    assert(received.includes('客户评价：已提交'));
  }
}
console.log('PASS: debugging selections, conditional notes, checklist states, subsystem descriptions, task invalidation and training validation');
