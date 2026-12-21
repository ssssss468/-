// Runs only the read-only responsibility service; does not start application workers.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const Module = require('node:module');
const root = path.resolve(__dirname, '..');
const ts = require('typescript');
require('reflect-metadata');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  if (name.startsWith('@shared/')) name = path.join(root, 'shared', name.slice(8));
  if (name.startsWith('@server/')) name = path.join(root, 'server', name.slice(8));
  return resolve.call(this, name, parent, ...rest);
};
require.extensions['.ts'] = function (mod, file) {
  mod._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      experimentalDecorators: true, emitDecoratorMetadata: true, esModuleInterop: true },
  }).outputText, file);
};
const { ContractResponsibilitiesService, batchContract, matchesBatch } = require('../server/modules/service-center/contract-responsibilities.service.ts');
const row = (record_id, fields) => ({ record_id, fields });
async function unit() {
  const clauses = [row('recClause1', { 合同号: 'A1', 条款名称: 'A1条款', 合同类型: '销售合同' }),
    row('recClause10', { 合同号: 'A10', 条款名称: 'A10条款', 合同类型: '延保合同' }),
    row('recClauseOnly', { 合同号: 'B2', 条款名称: '仅有条款' })];
  const responsibilities = [row('recBatch1', { 合同号: 'A1', 出库单号: 'OUT-1', 责任状态: '服务中', 服务结束日期: Date.parse('2026-12-11T00:00:00+08:00') }),
    row('recBatch2', { 合同服务条款: ['recClause1'], 出库单号: ' OUT-2 ', 责任状态: '已到期' }),
    row('recBatch10', { 合同号: 'A10' }),
    row('recUnknown', { 合同号: 'A1、A10', 历史来源项目: ['recProject1'] }),
    row('recConflict', { 合同号: 'A10', 出库单号: 'UNASSIGNED', 合同服务条款: ['recClause1'], 历史来源项目: ['recProject1'] })];
  const tables = { responsibilityClauses: clauses, responsibilities,
    projects: [row('recProject1', { 项目合同关联: ['recRel1', 'recRel2', 'recRel3'] })],
    contracts: [row('recRel1', { 合同号: 'A1', 关联项目: ['recProject1'] }),
      row('recRel2', { 合同号: 'A1', 关联项目: ['recProject1'] }),
      row('recRel3', { 合同号: 'C3', 关联项目: ['recProject1'] })], providers: [] };
  const repository = {
    search: async key => ({ items: tables[key], has_more: false }),
    get: async (key, id) => tables[key].find(r => r.record_id === id),
    batchGet: async (key, ids) => tables[key].filter(r => ids.includes(r.record_id)),
  };
  const service = new ContractResponsibilitiesService(repository);
  const global = await service.list({});
  assert.equal(global.total, 3); assert.equal(global.unassignedCount, 2);
  assert.equal(global.items.find(r => r.contractNo === 'A1').batchCount, 2);
  assert.equal(global.items.find(r => r.contractNo === 'B2').batchCount, 0);
  const project = await service.list({ projectId: 'recProject1' });
  assert.deepEqual(project.items.map(r => r.contractNo), ['A1', 'C3']);
  assert.equal(project.unassignedCount, 2);
  assert.deepEqual(project.items[0].registeredOutboundNumbers, ['OUT-1', 'OUT-2']);
  assert.deepEqual(project.items[1].registeredOutboundNumbers, []);
  const filtered = await service.list({ projectId: 'recProject1', status: '服务中', pageSize: 1 });
  assert.equal(filtered.items[0].batchCount, 1);
  assert.deepEqual(filtered.items[0].registeredOutboundNumbers, ['OUT-1', 'OUT-2']);
  const batches = await service.batches({ contractNo: 'A1', pageSize: 1 });
  assert.equal(batches.total, 2); assert.equal(batches.items.length, 1); assert.equal(batches.hasMore, true);
  assert.deepEqual(Object.keys(batches.items[0].values).sort(), ['合同号','起算规则','出库单号','服务开始日期','服务结束日期','记录来源'].sort());
  assert.equal(batches.items[0].values['合同号'], 'A1');
  const next = await service.batches({ contractNo: 'A1', pageSize: 1, cursor: batches.nextCursor });
  assert.notEqual(next.items[0].id, batches.items[0].id); assert.equal(next.hasMore, false);
  assert.equal((await service.list({ status: '服务中', pageSize: 1 })).total, 1);
  assert.equal((await service.batches({ unassigned: true })).items[0].id, 'recUnknown');
  await assert.rejects(service.batches({ projectId: 'recProject1', contractNo: 'A10' }), /未关联/);
  await assert.rejects(service.clause('recClause10', { projectId: 'recProject1' }), /未关联/);
  await assert.rejects(service.list({ projectId: 'invalid' }), /标识无效/);
  await assert.rejects(service.list({ cursor: '-1' }), /分页位置无效/);
  assert.equal(batchContract(row('x', { 合同号: 'A10', 合同服务条款: ['recClause1'] }), new Map([['recClause1', 'A1']])), '');
  const now = Date.parse('2026-12-11T12:00:00+08:00');
  assert.equal(matchesBatch(responsibilities[0], { expiry: 'next30' }, now), true);
  assert.equal(matchesBatch(responsibilities[0], { expiry: 'expired' }, now), false);
  assert.equal(matchesBatch(row('x', { 服务结束日期: Date.parse('2027-01-10T00:00:00+08:00') }), { expiry: 'next30' }, now), true);
  assert.equal(matchesBatch(row('x', { 服务结束日期: Date.parse('2027-01-11T00:00:00+08:00') }), { expiry: 'next30' }, now), false);
  assert.equal(matchesBatch(row('x', {}), { status: '状态待核实' }, now), true);
  const { plainToInstance } = require('class-transformer');
  const { validateSync } = require('class-validator');
  const { ContractResponsibilityBatchQueryDto } = require('../server/modules/service-center/responsibility-query.dto.ts');
  const dto = plainToInstance(ContractResponsibilityBatchQueryDto, { unassigned: 'false', refresh: 'false' }, { enableImplicitConversion: true });
  assert.equal(dto.unassigned, false); assert.equal(dto.refresh, false); assert.equal(validateSync(dto).length, 0);
  console.log('PASS: contract grouping, project isolation, clause-only, unassigned, filters, pagination, date boundaries, boolean DTO. No writes.');
}
async function live() {
  require('dotenv').config({ path: path.join(root, '.env.local'), quiet: true });
  const { BaseRepository } = require('../server/modules/service-center/base.repository.ts');
  const base = new BaseRepository();
  for (const name of ['create', 'update', 'remove']) base[name] = () => { throw Error('Writes prohibited in verification'); };
  const service = new ContractResponsibilitiesService(base);
  const list = await service.list({ pageSize: 12 });
  assert.ok(list.total > 0); assert.ok(list.items.length <= 12);
  assert.equal(new Set(list.items.map(r => r.contractNo)).size, list.items.length);
  const chosen = list.items.find(r => r.batchCount > 0) || list.items[0];
  const batches = await service.batches({ contractNo: chosen.contractNo, pageSize: 20 });
  assert.equal(batches.total, chosen.batchCount); assert.ok(batches.items.length <= 20);
  if (chosen.clause) assert.equal((await service.clause(chosen.clause.id, {})).id, chosen.clause.id);
  const knownClause = (await service.list({ search: '2505-0004' })).items.find(r => r.clause);
  assert.ok(knownClause?.clause);
  const original = await service.clause(knownClause.clause.id, {});
  assert.ok(original.values['条款依据']);
  assert.equal(original.values['服务责任类型'], '维保');
  const relations = await base.search('contracts', ['合同号', '关联项目'],
    { conjunction: 'and', conditions: [{ field_name: '合同号', operator: 'is', value: [chosen.contractNo] }] });
  const { ids } = require('../server/modules/service-center/base-value.ts');
  const projectId = relations.items?.flatMap(r => ids(r.fields['关联项目']))[0];
  if (projectId) {
    const scoped = await service.list({ projectId, search: chosen.contractNo });
    assert.ok(scoped.items.some(r => r.contractNo === chosen.contractNo));
    assert.equal((await service.batches({ projectId, contractNo: chosen.contractNo })).total, chosen.batchCount);
  }
  console.log(JSON.stringify({ liveReadOnly: true, contracts: list.total, unassigned: list.unassignedCount,
    firstPage: list.items.length, selectedContract: chosen.contractNo, selectedBatchCount: batches.total,
    originalVerified: true, projectScopeVerified: Boolean(projectId) }));
}
async function background() {
  const { PgDialect } = require('drizzle-orm/pg-core');
  const { gzipSync } = require('node:zlib');
  const { performance } = require('node:perf_hooks');
  const { setTimeout: wait } = require('node:timers/promises');
  const dialect = new PgDialect();
  const tables = [
    [row('recClauseDemo', { 合同号: 'DEMO-1', 条款名称: '演示条款' })],
    [row('recBatchDemo', { 合同号: 'DEMO-1', 服务责任名称: '演示批次', 起算规则: '设备发货日', 出库单号: 'DEMO-OUT' })],
  ];
  const encoded = gzipSync(JSON.stringify(tables)).toString('base64');
  let snapshot = { payload: encoded, version: '2026-12-15T01:00:00Z', age: 1000 }, lease;
  const database = { execute: async query => {
    const {sql, params} = dialect.sqlToQuery(query);
    if (sql.startsWith('select cache_key')) return [
      ...(snapshot ? [{ ...snapshot, cache_key: params[2], payload: params[1] === snapshot.version ? null : snapshot.payload }] : []),
      ...(lease ? [{ ...lease, cache_key: params[3] }] : []),
    ];
    if (sql.startsWith('insert') && sql.includes('returning cache_key')) {
      if (lease && (lease.payload !== 'failed' || !params[2])) return [];
      lease = { payload: params[1], age: 0 };
      return [{}];
    }
    if (sql.startsWith('with held')) {
      assert.equal(lease.payload, params[1]);
      snapshot = { payload: params[3], age: 0, version: new Date().toISOString() };
      lease = undefined;
      return [{ version: snapshot.version }];
    }
    if (sql.startsWith('update')) { lease = { payload: 'failed', age: 0 }; return []; }
    throw Error('Unexpected SQL');
  } };
  let fail = false, revision = 'DEMO-2';
  const base = { search: async key => {
    await wait(350);
    if (fail && key === 'responsibilities') throw Error('演示 Base 故障');
    const list = tables[key === 'responsibilityClauses' ? 0 : 1];
    return { items: list.map(item => ({ ...item, fields: { ...item.fields, 合同号: revision } })) };
  }, batchGet: async () => { throw Error('完整索引应直接返回批次详情'); } };
  const old = new ContractResponsibilitiesService(base);
  const candidate = new ContractResponsibilitiesService(base, database);
  const measure = async action => { const start = performance.now(); const value = await action(); return [value, Math.round(performance.now() - start)]; };
  const [baseline, beforeOpen] = await measure(() => old.list({}));
  const [, beforeRefresh] = await measure(() => old.list({ refresh: true }));
  const [first, afterOpen] = await measure(() => candidate.list({}));
  assert.equal(first.items[0].contractNo, 'DEMO-1');
  assert.equal(first.snapshotStatus, 'refreshing');
  const [current, afterRefresh] = await measure(() => candidate.list({ refresh: true }));
  assert.equal(current.items[0].contractNo, 'DEMO-1');
  assert.ok(afterOpen < beforeOpen && afterRefresh < beforeRefresh);
  await wait(420);
  const made = await candidate.list({});
  assert.equal(made.items[0].contractNo, baseline.items[0].contractNo);
  const batch = await candidate.batches({ contractNo: 'DEMO-2' });
  assert.equal(batch.items[0].values['出库单号'], 'DEMO-OUT');
  fail = true;
  revision = 'DEMO-3';
  await candidate.list({ refresh: true });
  await wait(420);
  const broken = await new ContractResponsibilitiesService(base, database).list({});
  assert.equal(broken.snapshotStatus, 'failed');
  assert.equal(broken.items[0].contractNo, 'DEMO-2');
  assert.equal(broken.snapshotUpdatedAt, made.snapshotUpdatedAt);
  snapshot = undefined;
  lease = undefined;
  const [empty, startup] = await measure(() => new ContractResponsibilitiesService(base, database).list({}));
  assert.equal(empty.snapshotStatus, 'preparing');
  assert.equal(empty.total, 0);
  await wait(420);
  console.log(JSON.stringify({ baselineOpenMs: beforeOpen, baselineRefreshMs: beforeRefresh, snapshotOpenMs: afterOpen, snapshotRefreshMs: afterRefresh, noSnapshotResponseMs: startup, retainedAfterFailure: true }));
}
(async () => { await unit(); await background(); if (process.argv.includes('--live')) await live(); })()
  .catch(error => { console.error(error.message); process.exitCode = 1; });
