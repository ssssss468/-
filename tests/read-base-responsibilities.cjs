// Explicitly read-only integration probe; no formal or demonstration records are written.
require('dotenv').config({ path: '.env.local', quiet: true });
require('reflect-metadata');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { BaseRepository } = require('../dist/server/modules/service-center/base.repository.js');
const { ResponsibilityLedgerService } = require('../dist/server/modules/service-center/responsibility-ledger.service.js');
(async () => {
  const base = new BaseRepository();
  base.write = () => { throw new Error('本次禁止写入业务数据'); };
  const service = new ResponsibilityLedgerService(base);
  const clauses = await service.clauses({ pageSize: 20 });
  const first = await service.list({ pageSize: 20 });
  assert.ok(first.items.length);
  assert.ok(first.items.every(row => row.values['记录来源']));
  const historical = await service.list({ recordSource: '历史资料待核实', pageSize: 20 });
  assert.ok(historical.items.length);
  assert.ok(historical.items.every(row => row.values['记录来源'] === '历史资料待核实'));
  const clauseFiltered = await service.list({ clauseId: 'recNonexistentRule', pageSize: 20 });
  assert.equal(clauseFiltered.items.length, 0);
  const result = { passed: true, readOnly: true, clauseTotal: clauses.total ?? clauses.items.length,
    responsibilityTotal: first.total, firstPage: first.items.length, historicalFilter: true,
    linkFilter: true, recordsWritten: 0 };
  fs.mkdirSync('output', { recursive: true });
  fs.writeFileSync('output/responsibility-base-read-verification.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
