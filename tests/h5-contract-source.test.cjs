const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '../client/public/mobile-delivery-home.html'), 'utf8');
const contextCode = html.slice(html.indexOf('function readContractResponse('), html.indexOf('/* ERP 台账合同搜索'));
const submitCode = html.slice(html.indexOf('function submitTicketToApi('), html.indexOf('/* ---------- 提交主流程'));

function fixture(response) {
  const contract = { live: true, contractId: 'contract-test', salesman: 'ERP销售员' };
  const elements = {};
  const messages = [];
  const requests = [];
  const context = {
    IS_MIAODA_ORIGIN: true, MIAODA_APP_BASE: '/app', state: { contract },
    SLA_OPTIONS: ['SLA-A', 'SLA-B', 'SLA-C'],
    miaodaCsrfToken: () => '', showToast: message => messages.push(message),
    setTriggerVal: () => {},
    $: key => elements[key] ??= { value: 'stale', textContent: '', hidden: false },
    fetch: async (...args) => { requests.push(args); return response; },
  };
  vm.createContext(context);
  vm.runInContext(contextCode + '\n' + submitCode, context);
  return { context, contract, elements, messages, requests };
}

test('H5合同上下文实际读取失败时显示具体原因、清空旧要求并允许重试', async () => {
  const message = '合同来源读取失败，请重试';
  const state = fixture({ ok: false, json: async () => ({ error: { message } }) });
  state.context.loadContractContext(state.contract);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.elements.fAcceptReqHint.textContent, message);
  assert.equal(state.contract.ctxError, message);
  assert.equal(state.contract.ctxLoaded, false);
  assert.equal(state.elements.fBuildReq.value, '');
  assert.equal(state.elements.fDebugReq.value, '');
  assert.equal(state.elements.fAcceptReq.value, '');
  assert.deepEqual(state.messages, [message]);
});

test('H5真实合同上下文正常时展示无歧义要求', async () => {
  const state = fixture({ ok: true, json: async () => ({
    needConstruction: false, debugMode: 'none',
    source: { salesName: 'ERP真实销售', acceptanceRequirement: 'none', serviceLevel: '' },
  }) });
  state.context.loadContractContext(state.contract);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.elements.fBuildReq.value, '无需施工');
  assert.equal(state.elements.fDebugReq.value, '无需调试');
  assert.equal(state.elements.fAcceptReq.value, '无需验收');
  assert.equal(state.elements.constructionDates.hidden, true);
});

test('H5上下文存在未细分的验收要求时仍回填已有合同字段，不报来源不完整', async () => {
  const state = fixture({ ok: true, json: async () => ({
    needConstruction: true, debugMode: 'onsite',
    source: { salesName: 'ERP真实销售', acceptanceRequirement: null, serviceLevel: '' },
  }) });
  state.context.loadContractContext(state.contract);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.contract.ctxLoaded, true);
  assert.equal(state.contract.ctxError, '');
  assert.equal(state.contract.salesName, 'ERP真实销售');
  assert.equal(state.contract.acceptReqCode, '');
  assert.equal(state.elements.fBuildReq.value, '需施工');
  assert.equal(state.elements.fDebugReq.value, '需调试');
  assert.deepEqual(state.messages, []);
});

test('H5历史remote合同回填需调试并归一为onsite，独立验收要求保留', async () => {
  const state = fixture({ ok: true, json: async () => ({
    needConstruction: false, debugMode: 'remote',
    source: { salesName: 'ERP真实销售', acceptanceRequirement: 'offline_customer', serviceLevel: '' },
  }) });
  state.context.loadContractContext(state.contract);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.contract.debugMode, 'onsite');
  assert.equal(state.elements.fDebugReq.value, '需调试');
  assert.equal(state.elements.fAcceptReq.value, '线下验收-客户模板');
  assert.deepEqual(state.messages, []);
});

test('H5提交前合同不存在时保留具体错误且绝不发起建单POST', async () => {
  const message = '销售合同不存在';
  const state = fixture({ ok: false, json: async () => ({ message }) });
  const result = await state.context.submitTicketToApi({ erpContractId: 'contract-test', latlng: '113,22' });
  assert.equal(result.ok, false);
  assert.equal(result.error, message);
  assert.equal(state.requests.length, 1);
  assert(state.requests[0][0].endsWith('/create-context'));
});
