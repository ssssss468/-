// Explicit opt-in integration test. Uses real Base through the same application
// service/repository as the UI. Never enables ordinary production writes.
require('dotenv').config({ path: '.env.local', quiet: true });
require('reflect-metadata');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
if (process.env.RUN_AISERVICE_DEMO_VALIDATION !== 'yes') {
  throw new Error('Set RUN_AISERVICE_DEMO_VALIDATION=yes explicitly to run');
}
process.env.AISERVICE_WRITES_ENABLED = 'true';
process.env.AISERVICE_DEMO_WRITES_ONLY = 'true';
const { BaseRepository } = require('../dist/server/modules/service-center/base.repository.js');
const { ServiceCenterService } = require('../dist/server/modules/service-center/service-center.service.js');
const { date, ids } = require('../dist/server/modules/service-center/base-value.js');
const base = new BaseRepository();
const service = new ServiceCenterService(base);
const today = date(Date.now());
const yesterday = date(Date.parse(today + 'T00:00:00+08:00') - 86400000);
const prefix = '【演示验证' + today.replaceAll('-', '') + '-' + Date.now().toString().slice(-6) + '】';
const evidence = { prefix, startedAt: new Date().toISOString(), records: [], checks: [] };
fs.mkdirSync('artifacts', { recursive: true });
function saveEvidence() {
  fs.writeFileSync('artifacts/demo-write-validation.json', JSON.stringify(evidence, null, 2));
}
async function create(key, values) {
  const record = await service.save(key, { values, requestId: randomUUID() }, undefined, true);
  assert.equal((await base.get(key, record.id)).fields['演示数据'], true);
  evidence.records.push({ key, id: record.id, name: record.name });
  saveEvidence();
  return record;
}
async function run() {
  const formalId = 'reczz28eFbVHimgH';
  const formalBefore = JSON.stringify(await base.get('projects', formalId));
  const a = await create('parties', { 主体名称: prefix + '原运营方A', 状态: '有效' });
  const b = await create('parties', { 主体名称: prefix + '新运营方B', 状态: '有效' });
  const contact = await create('contacts', { 姓名: prefix + '原运营联系人', 电话: '未提供（演示验证）', 所属单位: [a.id], 状态: '有效' });
  const provider = await create('providers', { 服务商名称: prefix + '协作服务商', 承接类型: ['施工', '维保'], 准入状态: '已准入' });
  const staff = await create('staff', { 姓名: prefix + '服务人员', 人员类型: '外部', 所属服务商: [provider.id], 状态: '在岗' });
  const project = await create('projects', { 项目名称: prefix + '交接测试项目', 详细地址: '虚构测试地址，不用于正式业务', 项目状态: '状态待核实' });
  await service.save('projects', { requestId: randomUUID(), values: { 服务范围说明: '演示修改已保存', 项目指定接单负责人: [staff.id], 关联服务商: [provider.id] } }, project.id);
  assert.equal((await service.get('projects', project.id)).values['服务范围说明'], '演示修改已保存');
  assert.deepEqual((await service.get('projects', project.id)).labels['实际接单负责人'], [staff.name]);
  assert.deepEqual((await service.get('projects', project.id)).labels['默认接单负责人'], []);
  evidence.checks.push('项目、运营方、联系人、服务商及人员新增，项目指定负责人关联回读通过');
  const relation = await create('partyRelations', { 所属项目: [project.id], '运营／使用方': [a.id], 负责范围: '演示停车场', 关系确认状态: '有效', 生效日期: yesterday });
  const cr = await create('contactRelations', { 所属项目: [project.id], 联系人: [contact.id], '对接运营／使用方': [a.id], 项目职责: ['运营联系人', '报修联系人'], 主要联系人: true, 允许提单: true, 关系确认状态: '有效', 生效日期: yesterday });
  assert.equal((await service.list('partyRelations', { projectId: project.id })).items.length, 1);
  assert.equal((await service.list('contactRelations', { projectId: project.id })).items.length, 1);
  evidence.checks.push('有效运营关系与联系人关系回读通过');
  const handover = { oldRelationId: relation.id, newPartyId: b.id, effectiveDate: today, scope: '演示停车场', note: '仅演示数据交接验证', contactRelationIds: [cr.id], requestId: randomUUID() };
  await assert.rejects(service.handover(project.id, { ...handover, newPartyId: a.id }), /不同的新运营/);
  await assert.rejects(service.handover(project.id, { ...handover, effectiveDate: '2026-02-30' }), /有效交接日期/);
  evidence.checks.push('同运营方交接及不存在的日期被拒绝');
  const result = await service.handover(project.id, handover);
  evidence.records.push({ key: 'partyRelations', id: result.newRelationId, name: '交接生成的新运营关系' });
  const old = await service.get('partyRelations', relation.id);
  const oldContact = await service.get('contactRelations', cr.id);
  assert.equal(old.effectiveStatus, '已结束');
  assert.equal(old.values['结束日期'], yesterday);
  assert.equal(oldContact.effectiveStatus, '已结束');
  const current = await service.list('partyRelations', { projectId: project.id });
  assert.equal(current.items.length, 1);
  assert.deepEqual(ids(current.items[0].values['运营／使用方']), [b.id]);
  assert.equal((await service.list('contactRelations', { projectId: project.id })).items.length, 0);
  assert.equal((await service.list('partyRelations', { projectId: project.id, all: true })).items.length, 2);
  assert.equal((await service.list('contactRelations', { projectId: project.id, all: true })).items.length, 1);
  assert.deepEqual((await service.get('projects', project.id)).labels['当前运营／使用方'], [b.name]);
  evidence.checks.push('交接成功：新方当前有效，旧方和选中旧联系人结束，历史保留，项目当前方切换');
  await assert.rejects(service.handover(project.id, { ...handover, requestId: randomUUID() }), /仅当前有效/);
  evidence.checks.push('已结束的原关系无法重复交接');
  assert.equal(JSON.stringify(await base.get('projects', formalId)), formalBefore);
  for (const record of evidence.records) assert.equal((await base.get(record.key, record.id)).fields['演示数据'], true);
  evidence.checks.push('全部写入记录均标记为演示，正式项目抽查前后完全一致');
  evidence.completedAt = new Date().toISOString();
  evidence.passed = true;
  saveEvidence();
  console.log(JSON.stringify(evidence, null, 2));
}
run().catch(error => {
  evidence.passed = false;
  evidence.error = error.message;
  saveEvidence();
  console.error(error.message);
  process.exitCode = 1;
});
