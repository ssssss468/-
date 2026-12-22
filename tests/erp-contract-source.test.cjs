require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  return originalResolve.call(this, name.startsWith('@shared/')
    ? path.resolve(__dirname, '../dist/shared', name.slice(8)) : name, parent, ...rest);
};
const { getTableName } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const { ErpContractService } = require('../dist/server/modules/delivery/erp-contract.service');
const { DeliveryFieldsService } = require('../dist/server/modules/delivery/legacy/modules/ticket/delivery-fields.service');
const { TicketFlowService } = require('../dist/server/modules/delivery/legacy/modules/ticket/ticket-flow.service');
const { readDeliveryFieldValues, readContractDeliverySource } = require('../dist/shared/delivery-source/delivery-fields');
const contractId = '11111111-1111-4111-8111-111111111111';
const recordId = '560132';
const docNo = 'AKE-J202209-0104';
const request = { recordId, docNo, title: '伪造项目', approvalStatus: 'C', owner: '伪造人员', salesName: '伪造销售', customerName: '伪造客户' };
const dialect = new PgDialect();
const property = name => name.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

function fixture({ values = ['1', '1', '2'], existing, responses, conflictInsert = false } = {}) {
  const data = { dly_contract: existing ? [structuredClone(existing)] : [], dly_ticket: [] };
  const calls = [];
  let writes = 0;
  const matches = (row, predicate) => {
    const query = dialect.sqlToQuery(predicate);
    return [...query.sql.matchAll(/"([a-z_]+)"\s*=\s*\$(\d+)/g)].every(match =>
      row[property(match[1])] === query.params[Number(match[2]) - 1]);
  };
  const db = { data };
  db.select = projection => ({ from: table => {
    let predicate;
    const query = { where: condition => (predicate = condition, query), limit: () => query,
      then: (resolve, reject) => Promise.resolve(data[getTableName(table)].filter(row => matches(row, predicate))
        .map(row => projection ? Object.fromEntries(Object.entries(projection)
          .map(([key, column]) => [key, row[property(column.name)]])) : structuredClone(row))).then(resolve, reject),
    };
    return query;
  } });
  db.insert = table => ({ values: value => ({
    onConflictDoNothing: () => ({ returning: async () => {
      if (conflictInsert) return [];
      writes++;
      data[getTableName(table)].push({ id: contractId, needConstruction: false, debugMode: 'onsite', ...structuredClone(value) });
      return [{ id: contractId }];
    } }),
  }) });
  db.update = table => ({ set: value => ({ where: async predicate => {
    writes++;
    for (const row of data[getTableName(table)].filter(row => matches(row, predicate))) Object.assign(row, structuredClone(value));
  } }) });
  const service = new ErpContractService(db);
  service.k3Call = async (_api, payload) => {
    const body = JSON.parse(payload.data);
    calls.push(body);
    if (body.FormId === 'CRM_Contract') return responses ?? [[Number(recordId), docNo, '123', 'C', '456', '789', ...values, '佛山市高明区新城市场']];
    if (body.FormId === 'BOS_ASSISTANTDATA_DETAIL') return [['123', 'ERP真实项目']];
    if (body.FormId === 'BD_Saler') return [['456', 'ERP真实销售']];
    if (body.FormId === 'BD_Customer') return [['789', 'ERP真实客户']];
    throw Error('unexpected form');
  };
  const fields = new DeliveryFieldsService(db, {});
  return { data, calls, service, fields, writes: () => writes };
}

function createInput(source, changes = {}) {
  return {
    contractId, needConstruction: false, debugMode: 'none',
    source: { salesUserId: source.salesUserId, salesName: source.salesName, serviceLevel: '', acceptanceRequirement: source.acceptanceRequirement },
    values: readDeliveryFieldValues({ province: '广东省', city: '佛山市', district: '禅城区',
      serviceAddress: '测试地址', longitude: 113, latitude: 22, parkingContact: '测试联系人', parkingContactPhone: '123', operatorInfo: '隔离测试管理方' }),
    ...changes,
  };
}

test('ensure只采信服务端真实ERP记录，保存原始三项并贯通无歧义上下文和建单', async () => {
  const state = fixture();
  const result = await state.service.ensureLocal(request);
  assert.deepEqual(result, { contractId, created: true });
  const row = state.data.dly_contract[0];
  assert.equal(row.title, 'ERP真实项目');
  assert.equal(row.needConstruction, false);
  assert.equal(row.debugMode, 'none');
  assert.equal(row.deliverySource.salesName, 'ERP真实销售');
  assert.equal(row.deliverySource.deliveryAddress, '佛山市高明区新城市场');
  assert.equal(row.deliverySource.acceptanceRequirement, 'none');
  assert.deepEqual(Object.fromEntries(['constructionValue', 'debuggingValue', 'acceptanceValue']
    .map(key => [key, row.deliverySource.erpSource[key]])), { constructionValue: '1', debuggingValue: '1', acceptanceValue: '2' });
  assert.equal(row.deliverySource.erpSource.recordId, recordId);
  assert(state.calls[0].FieldKeys.includes('F_QWZE_Combo_8ls,F_QWZE_Combo_izf,F_QWZE_Combo_fmu'));
  assert(state.calls[0].FieldKeys.includes('F_ora_Remarks1'));
  assert.match(state.calls[0].FilterString, /FDocumentStatus='C'/);
  const context = await state.fields.createContext(contractId);
  assert.equal(context.needConstruction, false);
  assert.equal(context.debugMode, 'none');
  assert.equal(context.source.deliveryAddress, '佛山市高明区新城市场');
  const flow = new TicketFlowService({}, {
    runWithTicketNo: async (_kind, work) => work('SC-TEST'),
    writeLog: async () => {},
  }, { resolveManager: async () => ({ staffId: 'grid-user', gridId: 'grid' }) }, {});
  flow.loadContract = async () => row;
  flow.insertTicket = async body => ({ id: 'test-ticket', ...body });
  const created = await flow.createDelivery(createInput(context.source), 'operator', 'record');
  assert.equal(created.currentNode, 'acceptance');
  assert.equal(created.status, 'completed');
  assert.equal(created.deliveryFields.manualSource.erpSource.recordId, recordId);
});

test('需施工与线上验收按已核实值映射，已有合同源更新而工单manualSource不被覆盖', async () => {
  const original = {
    id: contractId, docNo, docType: 'sales_contract', status: 'effective', needConstruction: false, debugMode: 'onsite',
    deliverySource: readContractDeliverySource({ salesUserId: 'existing-account', serviceLevel: 'SLA-A', acceptanceRequirement: 'none' }),
  };
  const state = fixture({ existing: original, values: ['0', '1', '0'] });
  state.data.dly_ticket.push({ id: 'old-ticket', deliveryFields: { manualSource: structuredClone(original.deliverySource) } });
  const snapshot = structuredClone(state.data.dly_ticket);
  await state.service.ensureLocal(request);
  const context = await state.fields.createContext(contractId);
  assert.equal(context.needConstruction, true);
  assert.equal(context.debugMode, 'none');
  assert.equal(context.source.acceptanceRequirement, 'online');
  assert.equal(context.source.salesUserId, 'existing-account');
  assert.equal(context.source.serviceLevel, 'SLA-A');
  assert.equal(context.source.salesName, 'ERP真实销售');
  assert.deepEqual(state.data.dly_ticket, snapshot);
});

test('未细分、缺失及未知ERP要求保留原值，正常回填并允许创建待关联工单', async () => {
  const originalFetch = global.fetch, originalKey = process.env.AMAP_WEB_SERVICE_KEY;
  process.env.AMAP_WEB_SERVICE_KEY = 'isolated-test-key';
  global.fetch = async url => {
    assert.match(String(url), /^https:\/\/restapi\.amap\.com\/v3\/geocode\/geo\?/);
    return { ok: true, json: async () => ({ status: '1', geocodes: [{
      province: '广东省', city: '佛山市', district: '禅城区',
      location: '113,22', formatted_address: '测试地址', level: '门牌号',
    }] }) };
  };
  try {
  for (const values of [['0', '0', '1'], ['1', '0', '2'], ['1', '1', '1'], ['', '1', '2'], ['1', '', '2'], ['1', '1', ''], ['1', '7', '2']]) {
    const state = fixture({ values });
    await state.service.ensureLocal(request);
    const row = state.data.dly_contract[0];
    assert.deepEqual([row.deliverySource.erpSource.constructionValue, row.deliverySource.erpSource.debuggingValue,
      row.deliverySource.erpSource.acceptanceValue], values);
    const context = await state.fields.createContext(contractId);
    assert.equal(context.source.salesName, 'ERP真实销售');
    assert.equal(context.needConstruction, row.needConstruction);
    assert.equal(context.debugMode, row.debugMode);
    assert.equal(context.source.acceptanceRequirement, row.deliverySource.acceptanceRequirement);
    const notifications = [];
    const flow = new TicketFlowService({}, {
      runWithTicketNo: async (_kind, work) => work('SC-TEST'),
      writeLog: async () => {},
      getTicketDetail: async id => ({ id }),
    }, { resolveManager: async () => ({ staffId: 'grid-user', gridId: 'grid' }) },
    { queue: async (...args) => notifications.push(args) });
    flow.loadContract = async () => row;
    let inserted;
    flow.insertTicket = async body => (inserted = { id: 'test-ticket', ...body });
    const input = createInput(context.source, { needConstruction: context.needConstruction, debugMode: context.debugMode });
    input.values.plannedConstructionStart = '2026-12-17T01:00:00Z';
    input.values.plannedConstructionEnd = '2026-12-17T02:00:00Z';
    await flow.createDelivery(input, 'operator');
    assert.equal(inserted.status, 'pending_project');
    assert.equal(inserted.currentNode, null);
    assert.equal(inserted.deliveryFields.manualSource.acceptanceRequirement, row.deliverySource.acceptanceRequirement);
    assert.deepEqual(inserted.deliveryFields.manualSource.erpSource, row.deliverySource.erpSource);
    assert.deepEqual(notifications, [['test-ticket', 'operator']]);
  }
  } finally {
    global.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.AMAP_WEB_SERVICE_KEY;
    else process.env.AMAP_WEB_SERVICE_KEY = originalKey;
  }
});

test('伪造ID、未审核、不唯一及ERP错误结果拒绝，不写本地；并发冲突有界返回', async () => {
  for (const responses of [[], [[999, docNo, '', 'C']], [[Number(recordId), docNo, '', 'D']],
    [[Number(recordId), docNo, '', 'C'], [999, docNo, '', 'C']]]) {
    const state = fixture({ responses });
    await assert.rejects(state.service.ensureLocal(request), /不存在、未审核或合同号不唯一/);
    assert.equal(state.writes(), 0);
  }
  const malformed = fixture({ responses: [{ Result: { Error: 'ERP failure' } }] });
  await assert.rejects(malformed.service.ensureLocal(request), /合同校验失败/);
  assert.equal(malformed.writes(), 0);
  const invalid = fixture();
  await assert.rejects(invalid.service.ensureLocal({ ...request, recordId: "1' or 1=1" }), /有效的ERP销售合同/);
  assert.equal(invalid.calls.length, 0);
  const conflict = fixture({ conflictInsert: true });
  await assert.rejects(conflict.service.ensureLocal(request), /合同号已被其他记录占用/);
  assert.equal(conflict.calls.filter(call => call.FormId === 'CRM_Contract').length, 1);
});

test('已有本地合同绑定不同ERP记录时拒绝覆盖', async () => {
  const source = readContractDeliverySource({ erpSource: { system: 'kingdee', formId: 'CRM_Contract',
    recordId: '999', contractNo: docNo, constructionValue: '1', debuggingValue: '1', acceptanceValue: '2',
    fetchedAt: new Date().toISOString() } });
  const state = fixture({ existing: { id: contractId, docNo, docType: 'sales_contract', deliverySource: source } });
  await assert.rejects(state.service.ensureLocal(request), /已关联其他ERP记录/);
  assert.equal(state.writes(), 0);
});

test('本地改写三项字段不能绕过ERP原始来源，验收来源写入口也拒绝覆盖', async () => {
  for (const change of [{ needConstruction: true }, { debugMode: 'onsite' }, { acceptanceRequirement: 'online' }]) {
    const state = fixture();
    await state.service.ensureLocal(request);
    const row = state.data.dly_contract[0];
    if (change.acceptanceRequirement) row.deliverySource.acceptanceRequirement = change.acceptanceRequirement;
    else Object.assign(row, change);
    await assert.rejects(state.fields.createContext(contractId), /与ERP原始来源不一致/);
    const flow = new TicketFlowService({}, {}, {}, {});
    flow.loadContract = async () => row;
    await assert.rejects(flow.createDelivery(createInput(row.deliverySource), 'operator', 'record'), /与ERP原始来源不一致/);
  }
  const state = fixture();
  await state.service.ensureLocal(request);
  const row = state.data.dly_contract[0];
  await assert.rejects(state.fields.saveSource(contractId, { ...row.deliverySource, acceptanceRequirement: 'online' }, 'admin'), /不能在本地手动修改/);
  assert.equal(row.deliverySource.acceptanceRequirement, 'none');
});

test('没有ERP原始来源的历史合同保留现有明确流程规则', async () => {
  const state = fixture({ existing: {
    id: contractId, docNo, docType: 'sales_contract', needConstruction: true, debugMode: 'remote',
    deliverySource: readContractDeliverySource({ salesName: '历史销售', acceptanceRequirement: 'offline_ours' }),
  } });
  const context = await state.fields.createContext(contractId);
  assert.equal(context.needConstruction, true);
  assert.equal(context.debugMode, 'onsite');
  assert.equal(context.source.acceptanceRequirement, 'offline_ours');
});


test('ERP需调试明确映射现场链，旧remote合同和旧客户端创建统一写入onsite', async () => {
  const state = fixture({ values: ['1', '0', '2'] });
  await state.service.ensureLocal(request);
  const row = state.data.dly_contract[0];
  assert.equal(row.debugMode, 'onsite');
  assert.equal(row.deliverySource.erpSource.debuggingValue, '0');
  assert.equal((await state.fields.createContext(contractId)).debugMode, 'onsite');
  row.debugMode = 'remote';
  const context = await state.fields.createContext(contractId);
  assert.equal(context.debugMode, 'onsite');
  const flow = new TicketFlowService({}, {
    runWithTicketNo: async (_kind, work) => work('SC-TEST'), writeLog: async () => {},
  }, { resolveManager: async () => ({ staffId: 'grid-user', gridId: 'grid' }) }, {});
  flow.loadContract = async () => row;
  flow.insertTicket = async body => ({ id: 'test-ticket', ...body });
  const created = await flow.createDelivery(createInput(context.source, { debugMode: 'remote' }), 'operator', 'record');
  assert.equal(created.dispatchMode, 'onsite');
  assert.equal(created.currentNode, 'debugging');
  assert.equal(created.status, 'pending_subsystem');
  assert.equal(row.debugMode, 'remote');
});
