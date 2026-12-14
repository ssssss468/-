require('./register-server-ts.cjs');
const assert = require('node:assert/strict'), { randomUUID } = require('node:crypto');
const { ResponsibilityBatchCreateService } = require('../server/modules/service-center/responsibility-batch-create.service.ts');
const { BaseRepository } = require('../server/modules/service-center/base.repository.ts');
const { ServiceCenterController } = require('../server/modules/service-center/service-center.controller.ts');
const { CreateResponsibilityBatchDto } = require('../server/modules/service-center/responsibility-query.dto.ts');
const { plainToInstance } = require('class-transformer'), { validateSync } = require('class-validator');
async function main() {
  let writes = 0, saved, count = 1, project;
  const selected = { id: 'recClause1', name: '条款', labels: {}, values: {
    合同号: 'DEMO-UNIT', 服务责任类型: '质保', 条款核实状态: '已核实', 起算规则: '设备发货日',
  } };
  const repository = {
    search: async (key, fields, filter) => key === 'responsibilityClauses'
      ? { items: Array.from({ length: count }, () => ({ record_id: 'recClause1', fields: { 合同号: 'DEMO-UNIT' } })) }
      : { items: saved && saved.fields['责任生成键'] === filter.conditions[0].value[0] ? [saved] : [] },
    createResponsibilityBatch: async values => { writes++; saved = { record_id: 'recCreated', fields: values }; return saved; },
    get: async (key, id) => key === 'responsibilityClauses' ? { record_id: selected.id, fields: selected.values }
      : key === 'projects' ? (project = id, id === 'recProject1' ? { fields: { 项目合同关联: ['recRel1'] } } : undefined) : saved,
    batchGet: async () => [{ fields: { 关联项目: ['recProject1'], 合同号: 'DEMO-UNIT' } }],
  };
  const contracts = { clause: async (id, scope) => { project = scope.projectId; return selected; }, recordCreated: () => {} };
  const service = new ResponsibilityBatchCreateService(repository, contracts);
  const body = { contractNo: 'DEMO-UNIT', clauseId: 'recClause1', projectId: 'recProject1',
    startRule: '设备发货日', outboundNo: 'XSCKD123', startDate: '2026-12-11', endDate: '2027-12-10', requestId: randomUUID() };
  assert.equal(validateSync(plainToInstance(CreateResponsibilityBatchDto, body)).length, 0);
  assert.ok(validateSync(plainToInstance(CreateResponsibilityBatchDto, { ...body, requestId: 'invalid' })).length);
  await assert.rejects(service.create({ ...body, startDate: '2026-02-30' }, 'actor'), /有效日期/);
  await assert.rejects(service.create({ ...body, endDate: '2026-12-10' }, 'actor'), /不能早于/);
  await assert.rejects(service.create({ ...body, contractNo: 'OTHER' }, 'actor'), /不匹配/);
  await assert.rejects(service.create({ ...body, projectId: 'recOther' }, 'actor'), /项目不存在/);
  count = 2; await assert.rejects(service.create(body, 'actor'), /不唯一/); count = 1;
  selected.values['条款核实状态'] = '已停用'; await assert.rejects(service.create(body, 'actor'), /已停用/);
  selected.values['条款核实状态'] = '已核实'; assert.equal(writes, 0);
  await assert.rejects(service.create({ ...body, outboundNo: '' }, 'actor'), /出库单号/);
  await assert.rejects(service.create({ ...body, startRule: '设备签收日', outboundNo: '' }, 'actor'), /出库单号/);
  const first = await service.create(body, 'actor'), retry = await service.create(body, 'actor');
  assert.equal(saved.fields['批次号'], 'XSCKD123');
  await assert.rejects(service.create({ ...body, outboundNo: 'XSCKD124' }, 'actor'), /内容已变化/);
  assert.equal(first.id, retry.id); assert.equal(writes, 1); assert.equal(project, body.projectId);
  assert.deepEqual(saved.fields['合同服务条款'], [body.clauseId]);
  assert.equal(saved.fields['记录来源'], '人工补录'); assert.equal(saved.fields['资料核实状态'], '已核实');
  assert.equal(saved.fields['责任类型'], '设备质保'); assert.equal(first.values['服务开始日期'], body.startDate);
  await assert.rejects(service.create({ ...body, endDate: '2028-01-01' }, 'actor'), /内容已变化/);
  selected.values['条款核实状态'] = '待核实'; selected.values['服务责任类型'] = '维保';
  await service.create({ ...body, requestId: randomUUID() }, 'actor');
  assert.equal(saved.fields['资料核实状态'], '待核实'); assert.equal(saved.fields['责任类型'], '维保服务');
  await service.create({ ...body, startRule: '验收合格日', outboundNo: undefined, requestId: randomUUID() }, 'actor');
  assert.equal(saved.fields['批次号'], undefined);
  let calls = 0;
  const controller = new ServiceCenterController(null, null, null, null, null, { create: () => { calls++; } });
  const req = roles => ({ userContext: { userId: 'actual-user-in-unit-test', isSystemAccount: false, roles } });
  assert.throws(() => controller.createResponsibilityBatch(req(['aiservice_projects_read']), body), /仅管理员/);
  assert.throws(() => controller.createResponsibilityBatch(req([]), body), /没有此功能/);
  assert.throws(() => controller.createResponsibilityBatch(req(undefined), body));
  controller.createResponsibilityBatch(req(['aiservice_admin']), body); assert.equal(calls, 1);
  const base = new BaseRepository(); base.configured = () => true;
  const old = process.env.AISERVICE_RESPONSIBILITY_CREATE_MODE;
  process.env.AISERVICE_RESPONSIBILITY_CREATE_MODE = 'closed';
  await assert.rejects(base.createResponsibilityBatch({}, randomUUID()), /暂未开放/);
  process.env.AISERVICE_RESPONSIBILITY_CREATE_MODE = 'demo';
  base.batchGet = async () => [{ fields: { 合同号: 'FORMAL', 条款名称: '正式条款' } }];
  await assert.rejects(base.createResponsibilityBatch({ 合同号: 'FORMAL', 合同服务条款: ['recFormal'] }, randomUUID()), /仅允许/);
  if (old === undefined) delete process.env.AISERVICE_RESPONSIBILITY_CREATE_MODE; else process.env.AISERVICE_RESPONSIBILITY_CREATE_MODE = old;
  console.log('PASS: required fields, calendar dates, date order, unique clause, contract binding, repeat-submit idempotency, type mapping, pending status, role gates, scoped write switch and demo-only boundary.');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
