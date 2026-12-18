/* Real service methods with in-memory persistence and controlled AMap HTTP replies.
 * No production requests, notifications or database connections.
 */
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const assert = require('node:assert/strict');
const ts = require('typescript');
require('reflect-metadata');
const root = path.resolve(__dirname, '..');
const ticketDir = 'server/modules/delivery/legacy/modules/ticket/';
const cache = new Map();
const allowed = new Set([
  'amap-geocode', 'delivery-map.controller', 'delivery-fields.service',
  'ticket-flow.service', 'delivery-change-log', 'ticket-utils',
  'delivery-fields.dto', 'ticket.dto',
]);
function load(relative) {
  const file = path.resolve(root, relative);
  if (cache.has(file)) return cache.get(file).exports;
  const m = new Module(file, module);
  cache.set(file, m);
  m.filename = file;
  m.paths = module.paths;
  m.require = id => {
    if (id === '@lark-apaas/fullstack-nestjs-core')
      return { DRIZZLE_DATABASE: 'test-db', NeedLogin: () => () => {}, CanRole: () => () => {} };
    if (id.startsWith('@shared/')) return load(id.replace('@shared/', 'shared/') + '.ts');
    if (id.startsWith('.')) {
      const target = path.resolve(path.dirname(file), id + '.ts');
      const rel = path.relative(root, target);
      if (rel.startsWith('shared') || target.endsWith(path.normalize('database/schema.ts')) ||
          allowed.has(path.basename(id))) return load(rel);
      // Unused injected collaborators are deliberately isolated.
      return {};
    }
    return require(id);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true },
  }).outputText, file);
  return m.exports;
}
const fields = load('shared/delivery-source/delivery-fields.ts');
const geo = load(ticketDir + 'amap-geocode.ts');
const { DeliveryFieldsService } = load(ticketDir + 'delivery-fields.service.ts');
const { TicketFlowService } = load(ticketDir + 'ticket-flow.service.ts');
const { DeliveryMapController } = load(ticketDir + 'delivery-map.controller.ts');
const { SaveDeliveryFieldsDto } = load(ticketDir + 'delivery-fields.dto.ts');
const { CreateDeliveryTicketDto } = load(ticketDir + 'ticket.dto.ts');
const id = '11111111-1111-4111-8111-111111111111';
const managerId = '22222222-2222-4222-8222-222222222222';
const nextManagerId = '33333333-3333-4333-8333-333333333333';
const originalFetch = global.fetch, originalKey = process.env.AMAP_WEB_SERVICE_KEY;
let calls = [], mode = 'normal';
const point = {
  longitude: 113.123456, latitude: 23.123456,
  province: '广东省', city: '佛山市', district: '禅城区', town: '祖庙街道',
  serviceAddress: '广东省佛山市禅城区祖庙街道测试路入口',
};
function installAmap() {
  process.env.AMAP_WEB_SERVICE_KEY = 'isolated-test-key';
  global.fetch = async input => {
    const url = new URL(input);
    calls.push(url.pathname);
    if (mode === 'network') throw Error('test-network');
    if (mode === 'api-error') return { ok: true, json: async () => ({ status: '0', infocode: '10001' }) };
    if (url.pathname.endsWith('/geocode/regeo'))
      return { ok: true, json: async () => ({
        status: '1',
        regeocode: {
          formatted_address: mode === 'no-address' ? [] : point.serviceAddress,
          addressComponent: {
            province: mode === 'municipality' ? '北京市' : point.province,
            city: mode === 'municipality' ? [] : point.city,
            district: mode === 'no-district' ? [] : point.district,
            township: mode === 'no-town' ? [] : point.town,
          },
        },
      }) };
    return { ok: true, json: async () => ({
      status: '1', geocodes: [{
        province: point.province, city: point.city, district: point.district,
        location: `${point.longitude},${point.latitude}`,
        formatted_address: point.serviceAddress,
        level: mode === 'coarse' ? '道路' : '门牌号',
      }],
    }) };
  };
}
function validValues(overrides = {}) {
  return fields.deliveryFieldValuesSchema.parse({
    ...point, projectManagerStaffId: managerId,
    parkingContact: '测试联系人', parkingContactPhone: '13800000000', operatorInfo: '地址测试运营方', ...overrides,
  });
}
function saveFixture(initial = validValues()) {
  let doc = { values: structuredClone(initial), revision: 4 };
  let write, stale = false, matches = 0, notifications = 0;
  const logs = [];
  const db = {
    select: () => ({ from: () => ({ where: async () =>
      [initial.debugStaffId, initial.assistDebugStaffId].filter(Boolean).map(id => ({ id, status: 'active' })) }) }),
    update: () => ({
      set: value => { write = value; return { where: () => ({
        returning: async () => {
          if (stale) return [];
          doc = { values: structuredClone(write.deliveryFields), revision: write.deliveryRevision };
          return [{ id }];
        },
      }) }; },
    }),
  };
  const svc = new DeliveryFieldsService(db, { writeLog: async (...args) => logs.push(args) },
    undefined, { queueCurrent: async () => { notifications++; } });
  svc.context = async () => ({ row: { currentNode: 'debugging', status: 'in_progress' }, projectId: null });
  svc.get = async () => structuredClone(doc);
  svc.resolveManager = async (...args) => {
    matches++;
    assert.deepEqual(args, [point.province, point.city, point.district, point.town]);
    return { staffId: nextManagerId, gridId: 'new-grid' };
  };
  return {
    svc, logs, get doc() { return doc; }, get write() { return write; },
    get matches() { return matches; }, get notifications() { return notifications; },
    makeStale: () => { stale = true; },
  };
}
async function run() {
  installAmap();
  // The API and validators use identical normalization and retain the chosen point.
  assert.deepEqual(await new DeliveryMapController().reverse(String(point.longitude), String(point.latitude)), point);
  await geo.validateServiceAddress(point, 'map');
  assert(calls.every(p => p.endsWith('/geocode/regeo')), 'map must never use forward geocoding');
  calls = [];
  await assert.rejects(geo.validateServiceAddress({ ...point, district: '南海区' }, 'map'), /行政区不一致/);
  await assert.rejects(geo.validateServiceAddress({ ...point, town: '伪造街道' }, 'map'), /行政区不一致/);
  await assert.rejects(geo.validateServiceAddress({ ...point, serviceAddress: '伪造的跨区地址' }, 'map'), /解析地址不一致/);
  for (const longitude of [NaN, Infinity, 181, null, '113'])
    await assert.rejects(geo.validateServiceAddress({ ...point, longitude }, 'map'), /有效位置/);
  for (const latitude of [NaN, Infinity, 91, null, '23'])
    await assert.rejects(geo.validateServiceAddress({ ...point, latitude }, 'map'), /有效位置/);
  await assert.rejects(geo.validateServiceAddress(point, 'forged'), /地址来源/);
  await assert.rejects(new DeliveryMapController().reverse('', '23'), /有效位置/);
  mode = 'no-district';
  await assert.rejects(geo.validateServiceAddress(point, 'map'), /完整地址和省市区/);
  mode = 'no-address';
  await assert.rejects(geo.validateServiceAddress(point, 'map'), /完整地址和省市区/);
  mode = 'municipality';
  const municipality = await geo.reverseServiceLocation(point.longitude, point.latitude);
  assert.equal(municipality.city, '北京市');
  mode = 'no-town';
  assert.equal((await geo.reverseServiceLocation(point.longitude, point.latitude)).town, '');
  await geo.validateServiceAddress({ ...point, town: '' }, 'map');
  mode = 'api-error';
  await assert.rejects(geo.validateServiceAddress(point, 'map'), /10001/);
  mode = 'network';
  await assert.rejects(geo.validateServiceAddress(point, 'map'), /暂时不可用/);
  mode = 'normal';
  calls = [];
  await geo.validateServiceAddress(point);
  assert(calls.some(p => p.endsWith('/geocode/geo')), 'old clients keep text validation');
  await assert.rejects(geo.validateServiceAddress({ ...point, longitude: 114 }, 'text'), /坐标不一致/);
  mode = 'coarse';
  await assert.rejects(geo.validateServiceAddress(point, 'text'), /定位过粗/);
  mode = 'normal';

  // Actual save method, actual schema parsing, change detection, matching and stored readback.
  const oldValues = validValues({ longitude: 113.1234 }); // only longitude differs
  const fixture = saveFixture(oldValues);
  const result = await fixture.svc.save(id, { revision: 4, addressSource: 'map', values: validValues() }, 'user');
  assert.equal(result.values.longitude, point.longitude);
  assert.equal(result.values.latitude, point.latitude);
  assert.equal(result.values.projectManagerStaffId, nextManagerId);
  assert.equal(result.revision, 5);
  assert.equal(fixture.matches, 1);
  assert.equal(fixture.write.gridId, 'new-grid');
  assert.equal(fixture.notifications, 0, 'address edit cannot enqueue reassignment notifications');
  assert.equal(fixture.logs.length, 1);
  assert.equal(fixture.write.deliveryFields.addressSource, undefined, 'source must never persist');
  assert.equal(fixture.write.handlerStaffId, undefined);
  assert.equal(fixture.write.status, undefined);
  assert.equal(fixture.write.serviceAddress, point.serviceAddress, 'main ticket address mirrors delivery fields');
  const confirmed = saveFixture(validValues({
    longitude: 113.1234, constructionStaffId: id, debugStaffId: managerId,
    acceptanceFiles: [{ name: '历史验收.pdf', url: 'https://example.com/history.pdf', filePath: 'history.pdf' }],
  }));
  const confirmedFiles = structuredClone(confirmed.doc.values.acceptanceFiles);
  await confirmed.svc.save(id, { revision: 4, addressSource: 'map', values: {
    ...confirmed.doc.values, longitude: point.longitude,
  } }, 'user');
  assert.equal(confirmed.doc.values.constructionStaffId, id);
  assert.equal(confirmed.doc.values.debugStaffId, managerId);
  assert.equal(confirmed.write.handlerStaffId, managerId, 'existing handler is retained');
  assert.deepEqual(confirmed.doc.values.acceptanceFiles, confirmedFiles);
  assert.equal(confirmed.notifications, 0);
  for (const change of [
    { latitude: point.latitude - 0.00001 },
    { serviceAddress: point.serviceAddress + '旧' },
    { town: '' },
  ]) {
    const edited = saveFixture(validValues(change));
    calls = [];
    await edited.svc.save(id, { revision: 4, addressSource: 'map', values: validValues() }, 'user');
    assert(calls.some(p => p.endsWith('/geocode/regeo')), 'every address field change must validate');
  }
  const forged = saveFixture(oldValues);
  await assert.rejects(forged.svc.save(id, { revision: 4, addressSource: 'map',
    values: validValues({ serviceAddress: '伪造地址' }) }, 'user'), /解析地址不一致/);
  assert.equal(forged.write, undefined, 'invalid location cannot write');
  const manualManager = saveFixture(oldValues);
  await assert.rejects(manualManager.svc.save(id, { revision: 4, addressSource: 'map',
    values: validValues({ projectManagerStaffId: nextManagerId }) }, 'user'), /不可手动修改/);
  assert.equal(manualManager.write, undefined);
  const noGrid = saveFixture(oldValues);
  noGrid.svc.resolveManager = async () => ({ staffId: null, gridId: null });
  await assert.rejects(noGrid.svc.save(id, { revision: 4, addressSource: 'map', values: validValues() }, 'user'), /网格负责人/);
  assert.equal(noGrid.write, undefined);
  const conflict = saveFixture(oldValues);
  conflict.makeStale();
  await assert.rejects(conflict.svc.save(id, { revision: 3, addressSource: 'map', values: validValues() }, 'user'), /其他人修改/);
  assert.equal(conflict.logs.length, 0);
  // Legacy incomplete addresses may save unrelated fields, without any AMap call.
  const historyValues = validValues({ longitude: null, latitude: null, province: '', city: '', district: '', town: '' });
  const history = saveFixture(historyValues);
  calls = [];
  await history.svc.save(id, { revision: 4, values: { ...historyValues, parkingContact: '只改现场联系人', operatorInfo: '试图覆盖运营方' } }, 'user');
  assert.equal(calls.length, 0);
  assert.equal(history.matches, 0);
  assert.equal(history.doc.values.operatorInfo, '地址测试运营方');
  assert.equal(history.doc.values.parkingContact, '只改现场联系人');
  await assert.rejects(history.svc.save(id, { revision: 5, values: { ...history.doc.values, serviceAddress: '修改地址' } }, 'user'), /有效位置/);
  const textSave = saveFixture(oldValues);
  calls = [];
  await textSave.svc.save(id, { revision: 4, values: validValues() }, 'user');
  assert(calls.some(p => p.endsWith('/geocode/geo')));

  // Actual create method, canonical request schema, in-memory insert and readback.
  let inserted, queued = 0;
  const source = fields.contractDeliverySourceSchema.parse({ salesName: '测试销售', acceptanceRequirement: 'online' });
  const support = {
    runWithTicketNo: async (_, insert) => insert('TEST-001'),
    writeLog: async () => {},
    getTicketDetail: async () => structuredClone(inserted),
  };
  const create = new TicketFlowService({}, support, {
    resolveManager: async () => ({ staffId: nextManagerId, gridId: 'new-grid' }),
  }, { queue: async () => { queued++; } });
  create.loadContract = async () => ({ id, status: 'active', title: '测试合同', docNo: 'TEST',
    needConstruction: false, debugMode: 'none', deliverySource: source });
  create.insertTicket = async data => (inserted = { id, ...data });
  const body = {
    contractId: id, needConstruction: false, debugMode: 'none', addressSource: 'map',
    source: { salesUserId: '', salesName: '测试销售', serviceLevel: '', acceptanceRequirement: 'online' },
    values: validValues(),
  };
  calls = [];
  const created = await create.createDelivery(body, 'user');
  assert.equal(created.deliveryFields.longitude, point.longitude);
  assert.equal(created.deliveryFields.latitude, point.latitude);
  assert.equal(created.deliveryFields.projectManagerStaffId, nextManagerId);
  assert.equal(created.deliveryFields.addressSource, undefined);
  assert.equal(created.addressSource, undefined);
  assert.equal(queued, 1, 'normal create still queues normal project association once');
  assert(calls.every(p => p.endsWith('/geocode/regeo')));
  inserted = null;
  await assert.rejects(create.createDelivery({ ...body, values: validValues({ district: '南海区' }) }, 'user'), /行政区不一致/);
  assert.equal(inserted, null);
  calls = [];
  const { addressSource: _, ...legacyBody } = body;
  await create.createDelivery(legacyBody, 'user');
  assert(calls.some(p => p.endsWith('/geocode/geo')));
  assert.equal(fields.manualDeliveryCreateSchema.safeParse({ ...body, addressSource: 'bad' }).success, false);
  assert.equal(fields.deliveryFieldValuesSchema.safeParse({ ...body.values, addressSource: 'map' }).success, false);
  const { validate } = require('class-validator');
  for (const Dto of [CreateDeliveryTicketDto, SaveDeliveryFieldsDto]) {
    assert((await validate(Object.assign(new Dto(), { addressSource: 'forged' })))
      .some(error => error.property === 'addressSource'));
    assert(!(await validate(Object.assign(new Dto(), { addressSource: 'map' })))
      .some(error => error.property === 'addressSource'));
  }
  console.log('PASS: real map/reverse, createDelivery and fields.save; map/text contracts, selected coordinates, tampering, municipality, missing region/address, API/network errors, coordinate-only edits, manager/grid matching, no-grid, no reassignment, legacy saves, revision conflicts and DTO validation');
}
run().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  global.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.AMAP_WEB_SERVICE_KEY;
  else process.env.AMAP_WEB_SERVICE_KEY = originalKey;
});
