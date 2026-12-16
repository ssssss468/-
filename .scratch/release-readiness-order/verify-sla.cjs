const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const assert = require('node:assert/strict');
const { load } = require('./load-server.cjs');
const html = fs.readFileSync('client/public/mobile-delivery-home.html', 'utf8');
const script = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
  .map(match => match[1]).find(text => text.includes('function submitTicketToApi('));
const tree = ts.createSourceFile('mobile.js', script, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const functionNames = ['submitTicketToApi', 'loadContractContext', 'applyContract'];
const declarations = tree.statements.filter(node => ts.isFunctionDeclaration(node) && functionNames.includes(node.name?.text));
assert.equal(declarations.length, 3);
let sent;
let contextLevel = 'SLA-A';
const elements = new Map();
const context = {
  IS_MIAODA_ORIGIN: true,
  MIAODA_APP_BASE: 'https://isolated.invalid/app/app_17jva2s4uvj',
  state: { contract: { salesName: '隔离销售' }, sla: null },
  SLA_OPTIONS: ['SLA-A', 'SLA-B', 'SLA-C'],
  $: id => {
    if (!elements.has(id)) elements.set(id, { classList: { remove() {} }, value: '', textContent: '' });
    return elements.get(id);
  },
  showToast() {},
  setTriggerVal: (element, value) => { element.value = value; },
  clearTrigger: element => { element.value = ''; },
  miaodaCsrfToken: () => '',
  normalizeDebugRequirement: value => value,
  readContractResponse: response => response.json(),
  fetch: async (url, options) => {
    if (url.endsWith('/create-context')) return { json: async () => ({
      needConstruction: false, debugMode: 'none',
      source: { salesName: '隔离销售', salesUserId: '', serviceLevel: contextLevel, acceptanceRequirement: 'none' },
    }) };
    if (options?.method === 'POST') {
      sent = JSON.parse(options.body);
      return { status: 201, json: async () => ({ id: 'isolated-order', ticketNo: 'SC-ISOLATED' }) };
    }
    return { ok: true, json: async () => ({ job: { card: 'not-sent' } }) };
  },
};
vm.createContext(context);
vm.runInContext(declarations.map(declaration => declaration.getText(tree)).join('\n'), context);
(async () => {
  const payload = {
    erpContractId: '11111111-1111-4111-8111-111111111111', sla: 'SLA-C', latlng: '113,23',
    province: '广东省', city: '佛山市', district: '禅城区',
    address: '隔离地址', contact: '隔离联系人', contactPhone: '分机001',
  };
  const result = await context.submitTicketToApi(payload);
  assert.equal(result.ok, true);
  assert.equal(sent.source.serviceLevel, 'SLA-C');
  for (const level of ['SLA-B', '旧合同非枚举文本']) {
    contextLevel = level;
    await context.submitTicketToApi(payload);
    assert.equal(sent.source.serviceLevel, 'SLA-C');
  }
  contextLevel = 'SLA-A';
  await context.submitTicketToApi({ ...payload, sla: '' });
  assert.equal(sent.source.serviceLevel, '', '空选择继续交由原表单规则处理');
  const flush = () => new Promise(resolve => setImmediate(resolve));
  context.applyContract({ id: 'cached', name: '已缓存合同', serviceLevel: 'SLA-B', live: false });
  assert.equal(context.state.sla, 'SLA-B');
  context.applyContract({ id: 'async', name: '异步合同', contractId: 'ctx', live: true });
  context.state.sla = 'SLA-C';
  await flush();
  assert.equal(context.state.sla, 'SLA-C', '异步来源不覆盖用户已选值');
  context.applyContract({ id: 'reload', name: '重选合同', serviceLevel: 'SLA-B', live: false });
  assert.equal(context.state.sla, 'SLA-B');
  contextLevel = '非法来源';
  context.applyContract({ id: 'invalid', name: '旧合同', live: true });
  await flush();
  assert.equal(context.state.sla, null);

  contextLevel = 'SLA-A';
  await context.submitTicketToApi(payload);
  const { TicketFlowService } = load('server/modules/delivery/legacy/modules/ticket/ticket-flow.service.ts');
  const { DeliveryFieldsService } = load('server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts');
  const { readContractDeliverySource } = load('shared/delivery-source/delivery-fields.ts');
  const contract = { id: payload.erpContractId, title: '合同', status: 'active', needConstruction: false, debugMode: 'none',
    deliverySource: readContractDeliverySource({ salesName: '隔离销售', serviceLevel: 'SLA-A', acceptanceRequirement: 'none' }) };
  let persisted, queued = 0;
  const support = {
    runWithTicketNo: async (_type, callback) => callback('SC-ISOLATED'),
    writeLog: async () => {},
    getTicketDetail: async () => persisted,
  };
  const flow = new TicketFlowService({}, support, { resolveManager: async () => ({ staffId: contract.id }) }, { queue: async () => { queued++; } });
  flow.loadContract = async () => contract;
  flow.insertTicket = async value => {
    persisted = { ...value, id: contract.id, deliveryRevision: 0 };
    return persisted;
  };
  await flow.createDelivery(sent, 'isolated-user');
  assert.equal(persisted.deliveryFields.manualSource.serviceLevel, 'SLA-C');
  assert.equal(persisted.deliveryFields.serviceLevel, 'SLA-C');
  assert.equal(queued, 1);
  const chain = { from() { return chain; }, where() { return chain; }, limit: async () => [] };
  const fields = new DeliveryFieldsService({ select: () => chain }, support);
  fields.context = async () => ({ row: persisted, sourceContract: contract, project: null, projectId: null });
  fields.resolveManager = async () => ({ staffId: null });
  const readback = await fields.get(contract.id);
  assert.equal(readback.values.serviceLevel, 'SLA-C');
  assert.equal(readback.source.serviceLevel, 'SLA-C');
  console.log(JSON.stringify({
    scope: '实际H5提交函数，隔离HTTP边界',
    chosenServiceLevel: 'SLA-C',
    contextServiceLevel: 'SLA-A',
    postedServiceLevel: sent.source.serviceLevel,
    persistedServiceLevel: readback.values.serviceLevel,
    cases: 10,
    mismatchConfirmed: sent.source.serviceLevel !== 'SLA-C',
    productionWrites: 0,
  }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });

