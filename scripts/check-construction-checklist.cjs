const fs = require('fs');
const path = require('path');
const Module = require('module');
const assert = require('assert/strict');
const root = path.resolve(__dirname, '..');
const ts = require(root + '/node_modules/typescript');
const React = require(root + '/node_modules/react');
const { renderToStaticMarkup } = require(root + '/node_modules/react-dom/server');
const modules = new Map();
function shared(file) {
  file = path.resolve(file);
  if (modules.has(file)) return modules.get(file).exports;
  const mod = new Module(file, module);
  modules.set(file, mod);
  mod.paths = Module._nodeModulePaths(root);
  const original = mod.require.bind(mod);
  mod.require = id => id.startsWith('.')
    ? shared(path.resolve(path.dirname(file), id) + '.ts') : original(id);
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, file);
  return mod.exports;
}
const construction = shared(root + '/shared/delivery-source/construction-execution.ts');
const validation = shared(root + '/shared/delivery-source/task-submit-validation.ts');
const checklist = construction.CONSTRUCTION_BASE_REQUIREMENTS.find(rule => rule.key === 'checklist');
assert.deepEqual(checklist, {
  key: 'checklist', label: '施工检查清单', min: 1, max: 2, stage: 'finish',
});
assert.equal(construction.constructionStateSchema.parse({}).checklistPolicyVersion, undefined);
assert.equal(construction.constructionStateSchema.parse({ checklistPolicyVersion: 1 }).checklistPolicyVersion, 1);
assert.equal(construction.constructionStateSchema.safeParse({ checklistPolicyVersion: 2 }).success, false);
const attachment = {
  name: '施工检查清单.xlsx', url: 'https://example.com/checklist.xlsx',
  filePath: 'construction/id/checklist.xlsx',
};
const draft = construction.constructionDraftSchema.parse({
  hiddenRecords: [{ part: '一号口', item: '布线', spec: '按图', quantity: '1' }],
});
for (const count of [0, 1, 2, 3]) {
  draft.files.checklist = Array.from({ length: count }, () => ({ ...attachment }));
  const errors = validation.constructionSubmitErrors({
    requirementsReady: true, requirements: [checklist],
  }, draft);
  assert.equal(errors.some(error => error.includes('施工检查清单')), count === 0 || count === 3);
}
assert(validation.constructionSubmitErrors({
  requirementsReady: false, requirements: [checklist],
}, draft).length > 0);

function render(readOnly, count) {
  const current = { ...draft, files: { checklist: Array.from({ length: count }, () => ({ ...attachment })) } };
  const states = ['finish', current, false, '', false];
  let stateIndex = 0;
  const inputs = [];
  const doc = {
    ticketId: 'id', revision: 0, appointmentAt: '2026-12-15T08:00:00Z',
    state: construction.constructionStateSchema.parse({
      draft: current, signIn: { time: '2026-12-15T09:00:00Z', longitude: 113, latitude: 23 },
    }),
    requirementsReady: true, needsCustomer: false,
    requirements: [checklist, { key: 'route', label: '完工线路走向图', min: 1, max: 1, stage: 'finish' }],
  };
  const file = root + '/client/src/delivery/legacy/pages/ticket-detail/ConstructionExecutionPanel.tsx';
  const mod = new Module(file, module);
  mod.paths = Module._nodeModulePaths(root);
  const original = mod.require.bind(mod);
  const box = props => React.createElement('div', null, props.children);
  mod.require = id => {
    if (id === 'react') return {
      ...React, useEffect: () => {}, useRef: () => ({ current: null }),
      useState: initial => [stateIndex < states.length ? states[stateIndex++] : initial, () => {}],
    };
    if (id === '@tanstack/react-query') return {
      useQuery: () => ({ data: doc, isLoading: false, isError: false }),
      useMutation: () => ({ isPending: false }), useQueryClient: () => ({}),
    };
    if (id.startsWith('@shared/')) return id.endsWith('/api.interface') ? construction
      : shared(root + '/shared/' + id.slice(8) + '.ts');
    if (id.endsWith('/ui/input')) return { Input: props => {
      inputs.push(props);
      return React.createElement('input', { type: props.type, accept: props.accept, disabled: props.disabled });
    } };
    if (id.endsWith('/ui/button')) return { Button: props => React.createElement('button', { disabled: props.disabled }, props.children) };
    if (id.includes('/ui/')) return new Proxy({}, { get: () => box });
    if (id.includes('TicketAttachment')) return {
      TicketAttachment: props => React.createElement('a', { href: props.url }, props.name),
    };
    if (id.endsWith('/useExecutionGuard')) return { useExecutionGuard: () => {} };
    if (id.endsWith('/SubmissionFeedback')) return { SubmissionFeedback: () => null };
    if (id.endsWith('/NodeCompletionStatus')) return { NodeCompletionStatus: ({ complete }) => React.createElement('span',null,complete?'已完成':'未完成') };
    if (id.endsWith('/ConstructionSaveHistory')) {
      const historyFile = root + '/client/src/delivery/legacy/pages/ticket-detail/ConstructionSaveHistory.tsx';
      const historyModule = new Module(historyFile, module);
      historyModule.require = mod.require;
      historyModule._compile(ts.transpileModule(fs.readFileSync(historyFile, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      }).outputText, historyFile);
      return historyModule.exports;
    }
    if (id.endsWith('/AppointmentStep') || id.endsWith('/CheckinAction') || id.endsWith('/ArrivalRecord')) {
      return { __esModule: true, default: box, CheckinAction: box, ArrivalRecord: box };
    }
    if (id.includes('/tickets/format')) return { formatDateTime: value => value };
    if (id.includes('api-error')) return { getErrorMessage: () => '' };
    if (id.includes('resolveAppUrl')) return { resolveAppUrl: value => value };
    if (id.startsWith('@lark-apaas/')) return {};
    if (id === 'qrcode') return {};
    if (id === 'sonner') return { toast: {} };
    return original(id);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, file);
  return {
    html: renderToStaticMarkup(React.createElement(mod.exports.default, {
      ticket: { id: 'id', currentNode: 'construction', status: 'in_progress' }, readOnly,
    })),
    inputs,
  };
}
const editable = render(false, 1);
assert(editable.html.includes('施工检查清单.xlsx'));
assert(editable.html.includes('https://example.com/checklist.xlsx'));
assert(editable.html.includes('1 份'));
const checklistInput = editable.inputs.find(input => input['aria-label'] === '施工检查清单');
assert.equal(checklistInput.accept, 'image/*,.pdf,.doc,.docx,.xls,.xlsx');
assert.equal(checklistInput.disabled, false);
assert.equal(editable.inputs.find(input => input['aria-label'] === '完工线路走向图').accept, 'image/*');
assert.equal(render(false, 2).inputs.find(input => input['aria-label'] === '施工检查清单').disabled, true);
const locked = render(true, 1);
assert(locked.html.includes('施工检查清单.xlsx'));
assert.equal(locked.inputs.length, 0);
console.log('PASS construction checklist requirement, policy compatibility, 0/1/2/3-file gate, upload format and read-only rendering');
