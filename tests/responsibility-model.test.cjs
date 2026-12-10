require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { planResponsibility, responsibilityEnd } = require('../dist/server/modules/service-center/responsibility-generation.plan.js');
const { responsibilityMatches } = require('../dist/server/modules/service-center/project-resource-values.js');
const { ResponsibilityLedgerService, ledgerFilter } = require('../dist/server/modules/service-center/responsibility-ledger.service.js');
const clause = { id: 'recRule', contractNo: 'C-1', version: 'v1', type: '设备质保', verified: true,
  active: true, trigger: '设备发货', periodMonths: 12, scope: '本批设备', evidence: '合同第6条',
  package: '全包', serviceMode: '上门', feeBoundary: '包修包换', startBasis: '确认未约定采用兜底' };
const event = { contractNo: 'C-1', system: 'ERP', eventId: 'shipment-event-1', batchId: 'shipment-1',
  type: '设备发货', occurredOn: '2026-12-10', evidence: '发货单1', verified: true };
test('一条合同条款分两批发货生成两个责任计划，期间分别计算且不要求项目', () => {
  const a = planResponsibility(clause, event);
  const b = planResponsibility(clause, { ...event, batchId: 'shipment-2', eventId: 'event-2', occurredOn: '2027-01-10' });
  assert.notEqual(a.key, b.key); assert.equal(a.end, '2027-12-09'); assert.equal(b.end, '2028-01-09');
  assert.equal(a.projectId, undefined); assert.equal(JSON.parse(a.snapshot).feeBoundary, '包修包换');
});
test('重复通知、日期更正、条款版本更新不为同批次生成另一个去重键', () => {
  const original = planResponsibility(clause, event);
  assert.equal(planResponsibility(clause, { ...event, eventId: 'retry-notification', occurredOn: '2026-12-11' }).key, original.key);
  assert.equal(planResponsibility({ ...clause, version: 'v2' }, event).key, original.key);
});
test('签收起算条款不按发货生成，同批验收不重复生成发货起算质保', () => {
  assert.throws(() => planResponsibility({ ...clause, trigger: '设备签收', startBasis: '合同明确约定' }, event), /起算条件/);
  assert.throws(() => planResponsibility(clause, { ...event, type: '项目验收' }), /起算条件/);
  assert.equal(planResponsibility({ ...clause, trigger: '设备签收', startBasis: '合同明确约定' },
    { ...event, type: '设备签收' }).start, '2026-12-10');
});
test('未核实、停用、错合同、缺凭据、周期未知不能生成实际责任', () => {
  for (const bad of [{ ...clause, verified: false }, { ...clause, active: false },
    { ...clause, contractNo: 'C-2' }, { ...clause, evidence: '' }, { ...clause, periodMonths: undefined }])
    assert.throws(() => planResponsibility(bad, event));
  assert.throws(() => planResponsibility(clause, { ...event, verified: false }));
  assert.throws(() => planResponsibility(clause, { ...event, batchId: '' }));
});
test('固定期间维保与半包约定保留，不臆造日期和项目', () => {
  const plan = planResponsibility({ ...clause, type: '维保服务', trigger: '约定日期', fixedStart: '2027-01-01',
    fixedEnd: '2027-12-31', package: '半包', feeBoundary: '人工包、配件另计' }, { ...event, type: '约定日期' });
  assert.equal(plan.start, '2027-01-01'); assert.equal(plan.end, '2027-12-31');
  assert.equal(JSON.parse(plan.snapshot).package, '半包');
});
test('日历月含起算日，处理闰年和月底，不接受溢出的日期', () => {
  assert.equal(responsibilityEnd('2026-01-31', 1), '2026-02-28');
  assert.equal(responsibilityEnd('2024-02-29', 12), '2025-02-28');
  assert.throws(() => responsibilityEnd('2026-02-30', 12));
  assert.throws(() => responsibilityEnd('2026-12-10', -1));
});
test('新的合同责任经项目合同关系出现于多个项目，不依赖历史来源项目', () => {
  const row = { fields: { '合同服务条款': ['recRule'], '合同号': 'C-1', '历史来源项目': ['recOther'] } };
  assert.equal(responsibilityMatches(row, 'recP1', new Set(), new Set(['C-1'])), true);
  assert.equal(responsibilityMatches(row, 'recP2', new Set(), new Set(['C-1'])), true);
  assert.equal(responsibilityMatches(row, 'recP3', new Set(), new Set(['C-10'])), false);
});
test('全局台账返回仅合同无项目责任，显示条款名；历史资料不冒充事件生成', async () => {
  const base = { search: async () => ({ items: [
    { record_id: 'recNew', fields: { '合同号': 'C-1', '合同服务条款': ['recRule'], '记录来源': '业务事件生成' } },
    { record_id: 'recOld', fields: { '合同号': 'C-2' } },
  ], has_more: false }), batchGet: async (key) => key === 'responsibilityClauses'
    ? [{ record_id: 'recRule', fields: { '条款名称': 'C-1质保' } }] : [] };
  const result = await new ResponsibilityLedgerService(base).list({});
  assert.equal(result.items.length, 2); assert.deepEqual(result.items[0].labels['合同服务条款'], ['C-1质保']);
  assert.equal(result.items[1].values['记录来源'], '历史资料待核实');
});
test('条款过滤与历史来源过滤同时生效，搜索不能扩大范围', () => {
  const filter = ledgerFilter({ clauseId: 'recRule', recordSource: '历史资料待核实', search: 'C-1' });
  assert.equal(filter.conjunction, 'and'); assert.equal(filter.conditions[0].field_name, '合同服务条款');
  assert.equal(filter.children.length, 2); assert.equal(filter.children[0].conditions[1].operator, 'isEmpty');
});
