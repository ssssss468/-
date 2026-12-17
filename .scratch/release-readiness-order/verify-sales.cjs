const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { PgDialect } = require('drizzle-orm/pg-core');
const { and } = require('drizzle-orm');
const { load } = require('./load-server.cjs');
const file = 'server/modules/delivery/legacy/modules/ticket/ticket-column-filters.ts';
const source = process.argv.includes('--baseline') ? execFileSync('git', ['show', '4730e05:' + file], { encoding: 'utf8' }) : undefined;
const { ticketColumnConditions } = load(file, source);
const { PGlite } = require('./sql-fixture/package/dist/index.cjs');
const { ticket, contract, staff } = load('server/modules/delivery/legacy/database/schema.ts');
const name = table => table[Symbol.for('drizzle:Name')];
const quote = value => '"' + value.replaceAll('"', '""') + '"';
const t = quote(name(ticket)), c = quote(name(contract)), s = quote(name(staff));
const dialect = new PgDialect();
(async () => {
  const db = new PGlite();
  await db.exec(`CREATE TABLE ${t}(id text, ticket_no text, delivery_fields jsonb, contract_id text);
    CREATE TABLE ${c}(id text, delivery_source jsonb);
    CREATE TABLE ${s}(id text, platform_user_id text, name text);`);
  for (const [id, manual, contractId] of [
    ['erp-name', { salesName: '王小明', salesUserId: '' }, null],
    ['platform-id', { salesName: '', salesUserId: '1001' }, null],
    ['both', { salesName: '王小明', salesUserId: '1002' }, null],
    ['contract-name', null, 'contract'],
    ['empty', {}, null],
    ['literal-wildcard', { salesName: '王%_\\明' }, null],
  ]) await db.query(`INSERT INTO ${t} VALUES($1,$1,$2,$3)`, [id, { manualSource: manual }, contractId]);
  await db.query(`INSERT INTO ${c} VALUES($1,$2)`, ['contract', { salesName: '王小明' }]);
  await db.query(`INSERT INTO ${s} VALUES ('staff-a','1001','王小明'),('staff-b','1002','王小明')`);
  async function search(query) {
    const condition = dialect.sqlToQuery(and(...ticketColumnConditions(query)));
    return (await db.query(`SELECT id FROM ${t} WHERE ` + condition.sql, condition.params)).rows.map(row => row.id).sort();
  }
  assert.deepEqual(await search({ salesName: '王小明' }), ['both', 'contract-name', 'erp-name', 'platform-id']);
  assert.deepEqual(await search({ salesName: '%_\\' }), ['literal-wildcard']);
  assert.deepEqual(await search({ salesName: '不存在' }), []);
  assert.deepEqual(await search({ salesUserId: '1001' }), ['platform-id']);
  assert.deepEqual(await search({ salesName: '王小明', ticketNo: 'contract' }), ['contract-name']);
  assert.deepEqual(await search({ salesName: '王小明', salesUserId: '1001' }), ['platform-id']);
  assert.deepEqual(await search({ salesName: "' OR 1=1 --" }), []);
  assert.equal(ticketColumnConditions({ salesName: '  ' }).length, 0);
  console.log(JSON.stringify({ pass: true, engine: 'PostgreSQL PGlite', cases: 8, productionWrites: 0 }));
  await db.close();
})().catch(error => { console.error(error); process.exitCode = 1; });
