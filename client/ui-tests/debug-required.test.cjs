const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../public/mobile-delivery-home.html'), 'utf8');
const contextCode = html.slice(html.indexOf('function readContractResponse('), html.indexOf('/* ERP 台账合同搜索'));
const submitCode = html.slice(html.indexOf('function submitTicketToApi('), html.indexOf('/* ---------- 提交主流程'));

function fixture(debugMode, acceptanceRequirement = 'offline_customer') {
  const contract = { live: true, contractId: 'test-contract', salesman: '隔离销售' };
  const elements = {};
  const posts = [];
  const messages = [];
  const source = { salesName: '隔离销售', salesUserId: '', serviceLevel: '', acceptanceRequirement };
  const context = {
    IS_MIAODA_ORIGIN: true, MIAODA_APP_BASE: '/isolated-app', state: { contract },
    sessionTickets: [], persistTickets: () => {},
    miaodaCsrfToken: () => 'isolated', showToast: message => messages.push(message),
    setTriggerVal: () => {},
    $: key => elements[key] ??= { value: '', textContent: '', hidden: false },
    fetch: async (url, options = {}) => {
      if (url.endsWith('/create-context')) return { ok: true, json: async () => ({ needConstruction: false, debugMode, source }) };
      if (options.method === 'POST') {
        posts.push(JSON.parse(options.body));
        return { ok: true, status: 201, json: async () => ({ id: 'isolated-ticket', ticketNo: '隔离测试单' }) };
      }
      return { ok: true, json: async () => ({}) };
    },
  };
  vm.createContext(context);
  vm.runInContext(contextCode + '\n' + submitCode, context);
  return { context, contract, elements, posts, messages };
}

for (const mode of ['onsite', 'remote']) {
  test(`H5真实脚本 ${mode} 回填需调试，提交规范onsite且保留客户模板验收`, async () => {
    const f = fixture(mode);
    f.context.loadContractContext(f.contract);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.elements.fDebugReq.value, '需调试');
    assert.equal(f.contract.debugMode, 'onsite');
    assert.equal(f.elements.fAcceptReq.value, '线下验收-客户模板');
    const result = await f.context.submitTicketToApi({
      erpContractId: 'test-contract', latlng: '113,23', province: '隔离省', city: '隔离市',
      district: '隔离区', address: '隔离地址', contact: '隔离联系人', contactPhone: '隔离号码',
    });
    assert.equal(result.ok, true);
    assert.equal(f.posts.length, 1);
    assert.equal(f.posts[0].debugMode, 'onsite');
    assert.equal(f.posts[0].source.acceptanceRequirement, 'offline_customer');
    assert.deepEqual(f.messages, []);
  });
}

test('H5真实脚本无需调试仍回填与提交none，线上验收不受调试合并影响', async () => {
  const f = fixture('none', 'online');
  f.context.loadContractContext(f.contract);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.elements.fDebugReq.value, '无需调试');
  assert.equal(f.elements.fAcceptReq.value, '线上验收');
  const result = await f.context.submitTicketToApi({ erpContractId: 'test-contract', latlng: '113,23' });
  assert.equal(result.ok, true);
  assert.equal(f.posts[0].debugMode, 'none');
  assert.equal(f.posts[0].source.acceptanceRequirement, 'online');
});

test('H5真实脚本未知调试要求保持空白，未伪装为无需调试', async () => {
  const f = fixture('unknown');
  f.context.loadContractContext(f.contract);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.elements.fDebugReq.value, '');
  assert.equal(f.contract.debugMode, '');
});
