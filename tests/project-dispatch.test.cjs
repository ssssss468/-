const assert = require('node:assert/strict');
const test = require('node:test');
const { resolveDispatch, planProjectDispatch } = require('../dist/server/modules/service-center/project-dispatch.plan.js');
const { WorkDirectory } = require('../dist/server/modules/work-orders/work-directory.js');

const row = (record_id, fields) => ({ record_id, fields });
const grid = row('recGrid', { 状态: '有效', 网格负责人: ['recGridOwner'] });
const person = id => row(id, { 状态: '在岗', 姓名: id, 妙搭用户ID: id, 飞书OpenID: id });
const people = [person('recGridOwner'), person('recDesignated')];
const grids = new Map([[grid.record_id, grid]]);
const staff = new Map(people.map(person => [person.record_id, person]));

test('指定接单保留网格默认值，清除指定后跟随网格', () => {
  const project = row('recProject', {
    接单责任归属: '我方网格负责', 所属服务网格: ['recGrid'], 项目指定接单负责人: ['recDesignated'], 默认接单负责人: ['recStale'],
  });
  assert.deepEqual(resolveDispatch(project, grids, staff), {
    personIds: ['recDesignated'], defaultPersonIds: ['recGridOwner'], source: '项目指定',
  });
  assert.deepEqual(planProjectDispatch([project], [grid], people)[0].fields, {
    默认接单负责人: ['recGridOwner'], 接单负责人来源: '项目指定',
  });
  project.fields['项目指定接单负责人'] = [];
  assert.deepEqual(resolveDispatch(project, grids, staff), {
    personIds: ['recGridOwner'], defaultPersonIds: ['recGridOwner'], source: '跟随网格',
  });
});

test('指定失效时待配置，缺失网格时忽略历史默认值', () => {
  const project = row('recProject', { 接单责任归属: '我方网格负责', 所属服务网格: ['recGrid'], 项目指定接单负责人: ['recMissing'] });
  assert.deepEqual(resolveDispatch(project, grids, staff), {
    personIds: [], defaultPersonIds: ['recGridOwner'], source: '待配置', reason: '指定人员无效或不在岗',
  });
  assert.deepEqual(resolveDispatch(row('recLegacy', { 默认接单负责人: ['recGridOwner'] }), grids, staff), {
    personIds: [], defaultPersonIds: [], source: '待配置', reason: '售后责任归属待核实',
  });
});

test('工单从演示项目关联的网格和人员解析接单人', async () => {
  const demo = record => row(record.record_id, { ...record.fields, 演示数据: true });
  const project = demo(row('recProject', { 接单责任归属: '我方网格负责', 所属服务网格: ['recGrid'], 默认接单负责人: ['recStale'] }));
  const byTable = { grids: [demo(grid)], staff: people.map(demo), providers: [] };
  const directory = new WorkDirectory({
    get: async () => project,
    batchGet: async (table, ids) => byTable[table].filter(record => ids.includes(record.record_id)),
  });
  assert.equal((await directory.project(project.record_id)).owner.id, 'recGridOwner');
  project.fields['项目指定接单负责人'] = ['recDesignated'];
  assert.equal((await directory.project(project.record_id)).owner.id, 'recDesignated');
});

test('本机演示的陈工由演示网格派单', async () => {
  const flags = { NODE_ENV: 'development', MIAODA_LOCAL_DEV: '1', AISERVICE_TICKETS_DEMO: 'true' };
  const previous = Object.fromEntries(Object.keys(flags).map(key => [key, process.env[key]]));
  Object.assign(process.env, flags);
  try {
    const project = await new WorkDirectory({}).project('demo-project');
    assert.equal(project.owner?.name, '陈工');
    assert.equal(project.ownerSource, '跟随网格');
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
