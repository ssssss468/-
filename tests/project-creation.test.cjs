require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { projectServiceState, matchProjectGrid } = require('../dist/shared/project-creation.js');
const { ProjectSetupService } = require('../dist/server/modules/service-center/project-setup.service.js');
const { ServiceCenterService } = require('../dist/server/modules/service-center/service-center.service.js');
const { ServiceCenterController } = require('../dist/server/modules/service-center/service-center.controller.js');
const { ContractResponsibilitiesService } = require('../dist/server/modules/service-center/contract-responsibilities.service.js');
const { definition } = require('../dist/server/modules/service-center/service-center.config.js');
const { validateValues } = require('../dist/server/modules/service-center/base-value.js');
const row = (record_id, fields) => ({ record_id, fields });
const region = { province: '广东省', city: '佛山市', district: '南海区', town: '桂城街道' };
const grid = (id, parts) => ({ id, name: id, province: '广东省', city: '', district: '', town: '', ...parts });
const evidence = (values = {}) => ({ status: '服务中', verified: true, start: '2026-01-01', end: '2026-12-31', ...values });

test('初始化不依赖人工选择或仅关联合同；待核实、待生效不误判生效', () => {
  for (const data of [[], [evidence({ verified: false })], [evidence({ start: '2027-01-01', end: '2027-12-31' })],
    [evidence({ status: '待生效' })], [evidence({ start: '' })], [evidence({ start: '2027-01-01' })]]) {
    assert.equal(projectServiceState(data, '2026-12-16'), '初始化');
  }
});
test('有效期边界包含结束当天；任一生效为服务中，全部核实且结束才完结', () => {
  assert.equal(projectServiceState([evidence({ end: '2026-12-16' })], '2026-12-16'), '服务中');
  assert.equal(projectServiceState([evidence({ end: '2026-12-15' })], '2026-12-16'), '服务完结');
  const closed = evidence({ status: '已终止' });
  assert.equal(projectServiceState([closed, evidence()], '2026-12-16'), '服务中');
  assert.equal(projectServiceState([closed, evidence({ status: '已到期', end: '2026-01-01' })], '2026-12-16'), '服务完结');
  assert.equal(projectServiceState([closed, evidence({ verified: false })], '2026-12-16'), '初始化');
});
test('网格按有效配置的最细层级匹配，同级多条不猜选；省份及镇街冲突排除', () => {
  const province = grid('province', {}), city = grid('city', { city: '佛山市' });
  const district = grid('district', { city: '佛山市', district: '南海区' });
  const town = grid('town', { ...region });
  assert.equal(matchProjectGrid(region, [province, city, district, town]).grid.id, 'town');
  assert.equal(matchProjectGrid(region, [province, city, district]).grid.id, 'district');
  assert.equal(matchProjectGrid(region, [town, { ...town, id: 'duplicate' }]).ambiguous, true);
  assert.equal(matchProjectGrid(region, [grid('wrongProvince', { ...region, province: '广西壮族自治区' })]).grid, undefined);
  assert.equal(matchProjectGrid(region, [grid('incomplete', { town: '桂城街道' })]).grid, undefined);
});
test('派生省市区、网格和状态不能由浏览器直接指定，服务范围不再可写', () => {
  for (const key of ['省', '市', '区／县', '所属服务网格', '项目状态', '关联服务商', '服务范围说明'])
    assert.throws(() => validateValues(definition('projects'), { [key]: key === '所属服务网格' ? ['recForged'] : '伪造值' }, false), /不能修改字段/);
});
test('地址解析只有有效且同环境网格参与；残缺分页拒绝保存', async () => {
  const service = new ProjectSetupService({ search: async () => ({ items: [], has_more: true }) });
  // Stub only external geocoding, keeping the production grid query/pagination implementation.
  const previous = global.fetch, key = process.env.AMAP_WEB_SERVICE_KEY;
  process.env.AMAP_WEB_SERVICE_KEY = 'test-fixture-key';
  global.fetch = async (url) => ({ ok: true, json: async () => String(url).includes('geocode/geo?')
    ? { status: '1', geocodes: [{ province: region.province, city: region.city, district: region.district, location: '113,23', level: '门牌号' }] }
    : { status: '1', regeocode: { addressComponent: { township: region.town } }, pois: [] } });
  try {
    await assert.rejects(service.resolve('广东省佛山市南海区桂城街道1号', true), /读取不完整/);
    const calls = [];
    service.base = { search: async (...args) => { calls.push(args); return { items: [row('recGrid', {
      网格名称: '桂城', 省: region.province, 市: region.city, '区／县': region.district, 所属镇街: region.town,
    })], has_more: false }; } };
    assert.equal((await service.resolve('广东省佛山市南海区桂城街道1号', true)).gridId, 'recGrid');
    assert.ok(calls[0][2].conditions.some((c) => c.field_name === '状态' && c.value[0] === '有效'));
    assert.ok(calls[0][2].conditions.some((c) => c.field_name === '演示数据' && c.value[0] === 'true'));
  } finally { global.fetch = previous; if (key === undefined) delete process.env.AMAP_WEB_SERVICE_KEY; else process.env.AMAP_WEB_SERVICE_KEY = key; }
});
function setupFixture() {
  const records = {
    providers: [row('recDealer', { 服务商名称: '【演示】经销商', 演示数据: true })],
    staff: [row('recPerson', { 姓名: '【演示】人员', 状态: '在岗', 所属服务商: ['recDealer'], 演示数据: true }),
      row('recOtherPerson', { 状态: '在岗', 所属服务商: ['recOther'], 演示数据: true })],
    grids: [row('recGrid', { 状态: '有效', 网格负责人: ['recPerson'], 演示数据: true })], projects: [],
  };
  const writes = [];
  const base = {
    get: async (table, id) => records[table]?.find((r) => r.record_id === id),
    batchGet: async (table, ids) => records[table]?.filter((r) => ids.includes(r.record_id)) || [],
    write: async (table, fields) => { const saved = row('recNewProject', fields); writes.push(saved); records[table].push(saved); return saved; },
  };
  const setup = new ProjectSetupService(base);
  setup.resolve = async () => ({ ...region, address: '测试地址', gridId: 'recGrid', gridName: '【演示】网格' });
  const index = { projectStates: async (rows) => new Map(rows.map((r) => [r.record_id, '初始化'])) };
  return { base, setup, index, writes };
}
const requestId = '5c6a5f47-8f52-4d94-9c30-4d1a25d79b7c';
test('旧版表单可更新无地址项目的接单人，派生字段不会写入 Base', async () => {
  const { base, setup, index, writes } = setupFixture();
  const get = base.get;
  base.get = async (table, id) => table === 'projects' && id === 'recExisting'
    ? row(id, { 项目名称: '【演示】项目', 接单责任归属: '我方网格负责', 演示数据: true })
    : get(table, id);
  setup.resolve = async () => assert.fail('未修改地址，无需重新匹配网格');
  const service = new ServiceCenterService(base, undefined, setup, index);
  await service.save('projects', { requestId, values: {
    项目名称: '【演示】项目', 项目状态: '状态待核实', 详细地址: '', 省: '广东省', 市: '佛山市',
    '区／县': '南海区', 所属服务网格: ['recGrid'], 关联服务商: [],
    项目指定接单负责人: ['recPerson'], 接单责任归属: '我方网格负责',
  } }, 'recExisting', true);
  assert.deepEqual(writes[0].fields['项目指定接单负责人'], ['recPerson']);
  for (const field of ['项目状态', '详细地址', '省', '市', '区／县', '所属服务网格', '关联服务商'])
    assert.equal(Object.hasOwn(writes[0].fields, field), false);
});
test('总部未指定接单人时跟随网格；服务端自动派生行政区并清除经销商', async () => {
  const { base, setup, index, writes } = setupFixture();
  const service = new ServiceCenterService(base, undefined, setup, index);
  const saved = await service.save('projects', { requestId, values: {
    项目名称: '【演示】新项目', 详细地址: '测试地址', 接单责任归属: '我方网格负责',
    售后负责经销商: ['recDealer'], 项目指定接单负责人: [],
  } }, undefined, true);
  assert.deepEqual(writes[0].fields['所属服务网格'], ['recGrid']);
  assert.deepEqual(writes[0].fields['售后负责经销商'], []);
  assert.deepEqual(writes[0].fields['项目指定接单负责人'], []);
  assert.equal(writes[0].fields['省'], '广东省');
  assert.equal(writes[0].fields['演示数据'], true);
  assert.equal(writes[0].fields['项目状态'], undefined); // derived display, no schema/data migration
  assert.equal(saved.values['项目状态'], '初始化');
  assert.deepEqual(writes[0].fields['默认接单负责人'], ['recPerson']);
  assert.equal(writes[0].fields['接单负责人来源'], '跟随网格');
});

test('新建总部项目保留指定人并优先接单，网格默认人继续保留为兜底', async () => {
  const { base, setup, index, writes } = setupFixture();
  await new ServiceCenterService(base, undefined, setup, index).save('projects', { requestId, values: {
    项目名称: '【演示】指定人项目', 详细地址: '测试地址', 接单责任归属: '我方网格负责',
    项目指定接单负责人: ['recOtherPerson'],
  } }, undefined, true);
  assert.deepEqual(writes[0].fields['项目指定接单负责人'], ['recOtherPerson']);
  assert.deepEqual(writes[0].fields['默认接单负责人'], ['recPerson']);
  assert.equal(writes[0].fields['接单负责人来源'], '项目指定');
});

test('总部编辑保留指定人、清除后恢复网格；从经销切换不隐式继承旧人员', async () => {
  const { setup } = setupFixture();
  const previous = row('recExisting', { 接单责任归属: '我方网格负责', 项目指定接单负责人: ['recOtherPerson'] });
  const retained = { 接单责任归属: '我方网格负责' };
  await setup.prepare(retained, previous, true);
  assert.equal(Object.hasOwn(retained, '项目指定接单负责人'), false);
  const cleared = { 项目指定接单负责人: [] };
  await setup.prepare(cleared, previous, true);
  assert.deepEqual(cleared['项目指定接单负责人'], []);
  const dealer = row('recExisting', { 接单责任归属: '服务商负责', 项目指定接单负责人: ['recPerson'] });
  const switched = { 接单责任归属: '我方网格负责' };
  await setup.prepare(switched, dealer, true);
  assert.deepEqual(switched['项目指定接单负责人'], []);
  const selected = { 接单责任归属: '我方网格负责', 项目指定接单负责人: ['recOtherPerson'] };
  await setup.prepare(selected, dealer, true);
  assert.deepEqual(selected['项目指定接单负责人'], ['recOtherPerson']);
});

test('总部指定人员必须唯一、存在、在岗且同环境；失败不写入', async () => {
  for (const scenario of ['multiple', 'missing', 'inactive', 'formal']) {
    const { base, setup, index, writes } = setupFixture();
    const get = base.get;
    base.get = async (table, id) => {
      const person = await get(table, id);
      return table === 'staff' && person && ['inactive', 'formal'].includes(scenario)
        ? row(id, { ...person.fields, ...(scenario === 'inactive' ? { 状态: '离岗' } : { 演示数据: false }) }) : person;
    };
    const people = scenario === 'multiple' ? ['recPerson', 'recOtherPerson']
      : [scenario === 'missing' ? 'recMissing' : 'recPerson'];
    await assert.rejects(new ServiceCenterService(base, undefined, setup, index).save('projects', { requestId, values: {
      项目名称: '【演示】项目', 详细地址: '测试地址', 接单责任归属: '我方网格负责', 项目指定接单负责人: people,
    } }, undefined, true), /只能指定一名|在岗服务人员|请选择一条有效档案/);
    assert.equal(writes.length, 0);
  }
});
test('经销项目必须指定在岗且属于该经销商的接单人；无负责人、错单位及无网格均拒绝', async () => {
  for (const people of [[], ['recOtherPerson']]) {
    const { base, setup, index, writes } = setupFixture();
    const service = new ServiceCenterService(base, undefined, setup, index);
    await assert.rejects(service.save('projects', { requestId, values: {
      项目名称: '【演示】经销项目', 详细地址: '测试地址', 接单责任归属: '服务商负责',
      售后负责经销商: ['recDealer'], 项目指定接单负责人: people,
    } }, undefined, true), people.length ? /在岗且属于负责经销商/ : /请指定/);
    assert.equal(writes.length, 0);
  }
  const { base, setup, index } = setupFixture();
  setup.resolve = async () => ({ ...region, address: '地址完整', issue: '地址已识别但CRM网格缺失' });
  await assert.rejects(new ServiceCenterService(base, undefined, setup, index).save('projects', {
    requestId, values: { 项目名称: '【演示】项目', 详细地址: '地址完整', 接单责任归属: '我方网格负责' },
  }, undefined, true), /CRM网格缺失/);
});
test('服务状态筛选跨服务端分页继续查找，不因当前页无匹配而漏掉后续项目', async () => {
  const base = { search: async (_key, _fields, _filter, cursor) => cursor
    ? { items: [row('recFound', {})], has_more: false }
    : { items: [row('recInitial', {})], has_more: true, page_token: 'next' } };
  const service = new ServiceCenterService(base, undefined, undefined, { mayHaveProjectState: async () => true });
  service.decorate = async (_key, rows) => rows.map((r) => ({ id: r.record_id, values: { 项目状态: r.record_id === 'recFound' ? '服务中' : '初始化' } }));
  const result = await service.list('projects', { status: '服务中', pageSize: 1 });
  assert.deepEqual(result.items.map((r) => r.id), ['recFound']);
  assert.equal(result.hasMore, false);
});
test('项目生命周期复用合同多对多范围，原始待核实责任不冒充生效', async () => {
  const service = new ContractResponsibilitiesService({ batchGet: async () => [row('recRelation', { 关联项目: ['recProject'], 合同号: 'DEMO-1' })] });
  service.index = async () => ({ clauses: [], clauseContracts: new Map(), batches: [row('recBatch', {
    合同号: 'DEMO-1', 责任状态: '服务中', 资料核实状态: '待核实', 服务开始日期: '2026-01-01', 服务结束日期: '2099-12-31',
  })] });
  const state = await service.projectStates([row('recProject', { 项目合同关联: ['recRelation'] })]);
  assert.equal(state.get('recProject'), '初始化');
});
test('仅有演示生效批次时，不扫描全量正式项目目录', async () => {
  const service = new ContractResponsibilitiesService({ batchGet: async () => [row('recDemo', { 演示数据: true })] });
  service.index = async () => ({ batches: [row('recDemo', { 资料核实状态: '已核实', 责任状态: '服务中',
    服务开始日期: '2020-01-01', 服务结束日期: '2099-12-31' })] });
  assert.equal(await service.mayHaveProjectState('服务中', false), false);
  assert.equal(await service.mayHaveProjectState('服务中', true), true);
});
test('地址解析入口沿用项目编辑权限，无权限用户不得调用', () => {
  const controller = new ServiceCenterController(undefined, undefined, undefined, undefined, undefined, undefined,
    { resolve: () => { throw Error('不得调用地址服务'); } });
  assert.throws(() => controller.resolveProjectAddress({ userContext: { userId: 'test' } }, { address: '地址' }), /权限/);
});
