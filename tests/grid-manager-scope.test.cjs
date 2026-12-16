const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const test = require('node:test');
const { DatabaseSync } = require('node:sqlite');
const { sql } = require('drizzle-orm');
const { PgDialect } = require('drizzle-orm/pg-core');
const ts = require('typescript');
require('reflect-metadata');
const root = path.resolve(__dirname, '..');
const cache = new Map();
function load(relative) {
  const file = path.resolve(root, relative);
  if (cache.has(file)) return cache.get(file).exports;
  const loaded = new Module(file, module);
  cache.set(file, loaded);
  loaded.paths = module.paths;
  loaded.require = name => {
    if (name === '@lark-apaas/fullstack-nestjs-core') return { DRIZZLE_DATABASE: 'isolated-db' };
    if (name.startsWith('@shared/')) return load('shared/' + name.slice(8) + '.ts');
    if (name.startsWith('.')) {
      const target = path.resolve(path.dirname(file), name + '.ts');
      if (target.includes(path.normalize('/shared/')) || target.endsWith(path.normalize('/database/schema.ts')) ||
        /(?:grid-manager|delivery-fields\.service|delivery-fields\.dto)\.ts$/.test(target)) return load(target);
      return {};
    }
    return require(name);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true },
  }).outputText, file);
  return loaded.exports;
}
const { gridAddressCondition } = load('server/modules/delivery/legacy/modules/ticket/grid-manager.ts');
const { DeliveryFieldsService } = load('server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts');
const dialect = new PgDialect();
const address = ['上海市', '上海市', '杨浦区', '平凉路街道'];
const grid = (id, city = '上海市', district = '', town = '', extra = {}) =>
  ({ id, province: '上海市', city, district, town, status: 'active', staffId: id + '-person', ...extra });
function fixture(grids) {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE dly_service_grid(id TEXT,province TEXT,city TEXT,district TEXT,town TEXT,status TEXT,staff_id TEXT);');
  const insert = db.prepare('INSERT INTO dly_service_grid VALUES(?,?,?,?,?,?,?)');
  for (const item of grids) insert.run(item.id,item.province,item.city,item.district,item.town,item.status,item.staffId);
  const select = predicate => {
    const query = dialect.sqlToQuery(predicate);
    return db.prepare('SELECT id AS gridId,staff_id AS staffId,staff_id AS staffName FROM dly_service_grid WHERE ' +
      query.sql.replace(/\$\d+/g, '?') + ' ORDER BY id').all(...query.params).map(item => ({...item}));
  };
  const persistence = { select: () => {
    const query = { from: () => query, leftJoin: () => query, where: predicate => ({
      limit: async count => select(predicate).slice(0,count),
    }) };
    return query;
  } };
  const service = new DeliveryFieldsService(persistence, {});
  return { service, select: values => select(gridAddressCondition(...values.map(value => sql`${value}`))).map(item => item.gridId) };
}

test('Shanghai city scope covers recognized Yangpu street without changing grid data', async () => {
  const {service,select} = fixture([grid('shanghai')]);
  assert.deepEqual(select(address),['shanghai']);
  assert.equal((await service.resolveManager(...address)).staffId,'shanghai-person');
});
test('most specific active prefix wins and unrelated finer regions do not suppress the parent', () => {
  const cases = [
    {grids:[grid('province',''),grid('city')],expected:'city'},
    {grids:[grid('city'),grid('district','上海市','杨浦区')],expected:'district'},
    {grids:[grid('district','上海市','杨浦区'),grid('street','上海市','杨浦区','平凉路街道')],expected:'street'},
    {grids:[grid('city'),grid('other','上海市','浦东新区','陆家嘴街道')],expected:'city'},
    {grids:[grid('city'),grid('other','上海市','杨浦区','五角场街道')],expected:'city'},
    {grids:[grid('city'),grid('inactive','上海市','杨浦区','平凉路街道',{status:'inactive'})],expected:'city'},
    {grids:[grid('city-1'),grid('city-2'),grid('district','上海市','杨浦区')],expected:'district'},
    {grids:[grid('nullable','上海市',null,null)],expected:'nullable'},
  ];
  for (const {grids,expected} of cases) assert.deepEqual(fixture(grids).select(address),[expected]);
});
test('same-level ambiguity is refused even when grids share a person', async () => {
  const {service} = fixture([grid('city-1'),grid('city-2',undefined,undefined,undefined,{staffId:'same-person'})]);
  await assert.rejects(service.resolveManager(...address),/多个网格/);
});
test('missing fine owner cannot silently fall back to broad owner', async () => {
  const {service,select} = fixture([grid('city'),grid('street','上海市','杨浦区','平凉路街道',{staffId:null})]);
  assert.deepEqual(select(address),['street']);
  assert.equal((await service.resolveManager(...address)).staffId,null);
});
test('wrong provinces, conflicting cities and non-contiguous empty scopes never match', () => {
  const {select} = fixture([
    grid('other-province','上海市','','',{province:'江苏省'}),
    grid('other-city','苏州市'),
    grid('invalid-city-gap','','杨浦区'),
    grid('invalid-district-gap','上海市','','平凉路街道'),
    grid('no-province','上海市','','',{province:''}),
  ]);
  assert.deepEqual(select(address),[]);
});
test('district scope retains town fallback; no address never selects an arbitrary grid', async () => {
  const {service,select} = fixture([grid('district','上海市','杨浦区')]);
  assert.deepEqual(select(['上海市','上海市','杨浦区','']),['district']);
  assert.deepEqual(select(['浙江省','杭州市','西湖区','']),[]);
  assert.deepEqual(await service.resolveManager('','',''),{gridId:null,staffId:null,staffName:null});
});
module.exports = { fixture, address, gridAddressCondition, dialect };
