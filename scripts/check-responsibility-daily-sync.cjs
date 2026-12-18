require('./register-server-ts.cjs');
const assert = require('node:assert/strict');
const { batchPlan, clauseValues, validateTerms } = require('../server/modules/responsibility-sync/responsibility-sync.plan.ts');
const { ResponsibilitySyncService } = require('../server/modules/responsibility-sync/responsibility-sync.service.ts');
const { BaseRepository } = require('../server/modules/service-center/base.repository.ts');
const { ResponsibilitySyncController } = require('../server/modules/responsibility-sync/responsibility-sync.controller.ts');

const source = { id: 'recOutbound', contractNo: 'DEMO-DAILY', batchNo: 'OUT-1', shipmentDate: '2026-12-11',
  signatureDates: ['2026-12-13'], receiptIds: ['receipt1'], updatedAt: '2026-12-14T00:00:00.000Z' };
const fields = { 合同号: source.contractNo, 服务责任类型: '质保', 条款核实状态: '已核实', 起算事件: '设备发货',
  起算规则: '发货开始质保12个月', 服务周期月数: 12, 条款版本: 'v1', 条款依据: '第八条：发货日开始质保12个月' };
const clause = { record_id: 'recClause', fields };
const terms = { contractType: '销售合同', serviceType: '质保', startEvent: '设备发货', startRule: '按发货日', periodMonths: 12,
  periodText: '一年', scope: '设备', serviceMode: '上门', servicePackage: '全包', feeBoundary: '', responseRequirements: '',
  inspectionRequirements: '', exclusions: '', evidence: '第八条质保一年', uncertainties: '', complete: true };

class Store {
  rows = new Map(); locked = false;
  async lock() { if (this.locked) return null; this.locked = true; return 'lease'; }
  async unlock() { this.locked = false; }
  async assertLock() {}
  async knownDocuments(ids) { return new Map(ids.filter(id => this.rows.has('documents:'+id)).map(id => [id,this.rows.get('documents:'+id).fingerprint])); }
  async state(key) { return this.rows.get(key); }
  async checkpoint(kind, result) { this.rows.set('cursor:' + kind, { result }); }
  async enqueue(kind, id, fingerprint, payload) {
    const key = kind + ':' + id, old = this.rows.get(key);
    if (old?.fingerprint === fingerprint) return false;
    this.rows.set(key, { job_key: key, kind, fingerprint, payload: JSON.stringify(payload), result: '', status: 'pending', attempts: 0 }); return true;
  }
  async cache(key, result) { this.rows.set(key, { result: JSON.stringify(result), status: 'cached', kind: 'cache' }); }
  async jobs(kind) { return [...this.rows.values()].filter(j => j.kind === kind && ['pending','retry'].includes(j.status) && j.attempts < 5); }
  async finish(job, status, result, count = false) { Object.assign(job, { status, result: JSON.stringify(result), attempts: job.attempts + Number(count) }); }
}

async function main() {
  const plan = batchPlan(source, clause);
  assert.equal(plan.values['服务开始日期'], Date.parse('2026-12-11T00:00:00+08:00'));
  assert.equal(plan.values['服务结束日期'], Date.parse('2027-12-10T00:00:00+08:00'));
  assert.equal(plan.key, batchPlan({ ...source, shipmentDate: '2026-12-12' }, clause).key);
  assert.equal(plan.key, batchPlan(source, { ...clause, record_id: 'recOther', fields: { ...fields, 条款版本: 'v2' } }).key);
  const signedClause = { ...clause, fields: { ...fields, 起算事件: '设备签收' } };
  assert.equal(batchPlan(source, signedClause).values['服务开始日期'], Date.parse('2026-12-13T00:00:00+08:00'));
  assert.throws(() => batchPlan({ ...source, signatureDates: ['2026-12-12','2026-12-13'] }, signedClause), /冲突/);
  assert.throws(() => batchPlan({ ...source, signatureDates: [] }, signedClause), /等待/);
  assert.throws(() => batchPlan(source, { ...clause, fields: { ...fields, 起算事件: '项目验收' } }), /本轮/);
  assert.throws(() => batchPlan(source, { ...clause, fields: { ...fields, 条款核实状态: '待核实' } }), /待核实/);
  assert.throws(() => batchPlan(source, { ...clause, fields: { ...fields, 服务周期月数: 0 } }), /不明确/);
  assert.throws(() => batchPlan({ ...source, shipmentDate: '2026-02-30' }, clause), /无效/);
  assert.equal(validateTerms(terms).periodMonths, 12);
  assert.throws(() => validateTerms({ ...terms, periodMonths: '一年' }), /不合法/);
  assert.equal(clauseValues(source.contractNo, terms, 'v1')['条款核实状态'], '待核实');
  assert.equal(clauseValues(source.contractNo, { ...terms, periodMonths: 0 }, 'v1')['服务周期月数'], 0);

  process.env.AISERVICE_BATCH_SYNC_MODE = 'demo'; process.env.AISERVICE_CONTRACT_OCR_MODE = 'demo';
  let activeClause, batch, writes = 0, parsed = 0, failAfterInsert = true;
  const base = {
    search: async key => ({ items: key === 'responsibilityClauses' ? (activeClause ? [activeClause] : []) : (batch ? [batch] : []) }),
    batchGet: async () => activeClause ? [activeClause] : [],
    get: async () => batch,
    writeResponsibilitySync: async (key, values) => {
      writes++; batch = { record_id: 'recBatch', fields: values };
      if (failAfterInsert) { failAfterInsert = false; throw Error('response lost after insert'); }
      return batch;
    },
  };
  const store = new Store();
  const client = { outbounds: async (since, until) => ({ items: [source], nextCursor: null, until }),
    documents: async (since, until) => ({ items: [], nextCursor: null, until }) };
  const ocr = { extract: async () => { parsed++; return { terms, text: 'full source text' }; } };
  const service = new ResponsibilitySyncService(client, ocr, store, base);
  assert.equal((await service.run('outbounds')).baseline, true);
  assert.equal((await service.run('outbounds')).pending, 1); assert.equal(writes, 0); // OCR never blocks ingestion.
  activeClause = clause;
  assert.equal((await service.run('outbounds')).failed, 1); assert.equal(writes, 1);
  await service.run('outbounds'); assert.equal(writes, 1); // Uncertain insert is reconciled, not duplicated.
  await service.run('outbounds'); assert.equal(writes, 1);
  source.shipmentDate = '2026-12-12';
  await service.run('outbounds'); assert.equal(writes, 2); assert.match(batch.fields['备注'], /日期修正/);
  activeClause = { ...clause, fields: { ...fields, 条款版本: 'v2' } }; source.shipmentDate = '2026-12-14';
  assert.equal((await service.run('outbounds')).pending, 1); assert.equal(writes, 2);

  const doc = { id: 'D1', contractNo: 'DEMO-DAILY', files: ['a.pdf'], updatedAt: '2026-12-11T00:00:00.000Z' };
  client.documents = async (since, until) => ({ items: [doc], until, nextCursor: null });
  await service.run('documents'); await service.run('documents'); await service.run('documents');
  assert.equal(parsed, 1); // Preserve existing verified clause; cache candidate once.
  assert.equal(writes, 2);
  doc.updatedAt = '2026-12-15T00:00:00.000Z';
  await service.run('documents');
  assert.equal(parsed, 2);
  assert.equal(writes, 2);
  await service.run('documents');
  assert.equal(parsed, 2);

  const repo = new BaseRepository();
  process.env.LARK_APP_ID = 'test'; process.env.LARK_APP_SECRET = 'test';
  await assert.rejects(repo.writeResponsibilitySync('responsibilities', { 合同号: 'FORMAL' }, 'token'), /不允许/);
  process.env.AISERVICE_BATCH_SYNC_MODE = 'off';
  await assert.rejects(repo.writeResponsibilitySync('responsibilities', { 合同号: 'DEMO-A' }, 'token'), /未开启/);
  const controller = new ResponsibilitySyncController(service);
  await assert.rejects(controller.run({ userContext: { userId: 'x', roles: [] } }, 'outbounds'), /管理员/);
  console.log('PASS daily sync: selected event/date, independent ingestion, pending replay, idempotency, correction audit, version/manual protection, OCR cache, field validation, write gates and admin authorization');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
