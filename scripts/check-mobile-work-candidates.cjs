const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const ts = require(path.join(root, 'node_modules/typescript'));
const file = path.join(root, 'server/modules/delivery/legacy/modules/ticket/acceptance-execution.service.ts');
const tables = Object.fromEntries(['staff', 'sysParam', 'ticket', 'ticketLog', 'contract'].map(name => [name, new Proxy({table: name}, {get: (target, key) => key === Symbol.toPrimitive ? () => name : key === 'table' ? target.table : `${name}.${String(key)}`})]));
const sql = (strings, ...values) => strings.reduce((text, part, index) => text + part + (index < values.length ? values[index] : ''), '');
const m = new Module(file, module);
m.paths = Module._nodeModulePaths(root);
m.require = name => {
  if (name === '@nestjs/common') return {Injectable: () => () => {}, Inject: () => () => {}};
  if (name === '@lark-apaas/fullstack-nestjs-core') return {};
  if (name === 'drizzle-orm') return {and: (...items) => items.join(' AND '), or: (...items) => items.join(' OR '), eq: (a, b) => `${a}=${b}`, like: (a, b) => `${a} LIKE ${b}`, inArray: (a, b) => `${a} IN (${b.join(',')})`, sql};
  if (name.endsWith('/schema')) return tables;
  if (name === './grid-manager') return {gridManagerId: 'grid_manager'};
  if (name.includes('delivery-bot') || name.includes('delivery-fields.service')) return {};
  if (name.includes('acceptance-execution')) return {acceptanceCommand: {}};
  if (name.includes('delivery-fields')) return {readDeliveryFieldValues: () => ({})};
  throw Error(`Unexpected import ${name}`);
};
m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true}}).outputText, file);
const savedId = '11111111-1111-4111-8111-111111111111';
const fallbackId = '22222222-2222-4222-8222-222222222222';
const params = [
  {paramKey: `delivery-acceptance-task:${savedId}`, paramValue: JSON.stringify({userId: 'owner'})},
  {paramKey: 'delivery-acceptance-task:33333333-3333-4333-8333-333333333333', paramValue: '561B0EF7'},
  {paramKey: 'delivery-acceptance-task:44444444-4444-4444-8444-444444444444', paramValue: JSON.stringify({userId: 'other'})},
];
const queries = [];
const db = {select: () => ({
  from(table) {
    const chain = {
      leftJoin() { return chain; },
      where(condition) {
        queries.push(String(condition));
        if (String(condition).includes('paramValue::jsonb') || String(condition).includes('param_value::jsonb')) throw Error('22P02 invalid input syntax for type json');
        return Promise.resolve(table === tables.sysParam ? params : String(condition).includes(savedId) ? [{id: savedId}, {id: fallbackId}] : [{id: fallbackId}]);
      },
    };
    return chain;
  },
})};
const service = new m.exports.AcceptanceExecutionService(db, {}, {}, {});
(async () => {
  assert.deepEqual((await service.candidateIds('owner', 'staff')).sort(), [savedId, fallbackId].sort());
  assert(!queries.some(query => /paramValue::jsonb|param_value::jsonb/.test(query)));
  console.log({malformedParameterSkipped: true, savedAssigneeKept: true, fallbackKept: true, unsafeJsonCastRemoved: true});
})().catch(error => { console.error(error.message); process.exitCode = 1; });
