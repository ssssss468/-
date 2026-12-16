const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const html = fs.readFileSync('client/public/mobile-delivery-home.html', 'utf8');
const script = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
  .map(match => match[1]).find(text => text.includes('function submitTicketToApi('));
const tree = ts.createSourceFile('mobile.js', script, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const declaration = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'submitTicketToApi');
assert.ok(declaration);
let sent;
const context = {
  IS_MIAODA_ORIGIN: true,
  MIAODA_APP_BASE: 'https://isolated.invalid/app/app_17jva2s4uvj',
  state: { contract: { salesName: '隔离销售' } },
  miaodaCsrfToken: () => '',
  normalizeDebugRequirement: value => value,
  readContractResponse: response => response.json(),
  fetch: async (url, options) => {
    if (url.endsWith('/create-context')) return { json: async () => ({
      needConstruction: false, debugMode: 'none',
      source: { salesName: '隔离销售', salesUserId: '', serviceLevel: 'SLA-A', acceptanceRequirement: 'none' },
    }) };
    if (options?.method === 'POST') {
      sent = JSON.parse(options.body);
      return { status: 201, json: async () => ({ id: 'isolated-order', ticketNo: 'SC-ISOLATED' }) };
    }
    return { ok: true, json: async () => ({ job: { card: 'not-sent' } }) };
  },
};
vm.createContext(context);
vm.runInContext(declaration.getText(tree), context);
(async () => {
  const result = await context.submitTicketToApi({
    erpContractId: 'isolated-contract', sla: 'SLA-C', latlng: '113,23',
    province: '广东省', city: '佛山市', district: '禅城区',
    address: '隔离地址', contact: '隔离联系人', contactPhone: '分机001',
  });
  assert.equal(result.ok, true);
  assert.equal(sent.source.serviceLevel, 'SLA-A');
  console.log(JSON.stringify({
    scope: '实际H5提交函数，隔离HTTP边界',
    chosenServiceLevel: 'SLA-C',
    contextServiceLevel: 'SLA-A',
    postedServiceLevel: sent.source.serviceLevel,
    mismatchConfirmed: sent.source.serviceLevel !== 'SLA-C',
    productionWrites: 0,
  }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
