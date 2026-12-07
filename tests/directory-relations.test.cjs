require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { ServiceCenterService } = require('../dist/server/modules/service-center/service-center.service.js');

test('主体关联查询严格按主体ID筛选并保留分页，不全量读取关系库', async () => {
  const calls = [];
  const service = new ServiceCenterService({
    search: async (...args) => {
      calls.push(args);
      return {items: [], has_more: true, page_token: 'next', total: 51};
    },
    batchGet: async () => [],
  });
  for (const [entity, query, field, id] of [
    ['partyRelations', {partyId:'recUnit', all:true}, '运营／使用方', 'recUnit'],
    ['contactRelations', {partyId:'recUnit', all:true}, '对接运营／使用方', 'recUnit'],
    ['contactRelations', {contactId:'recPerson', all:true}, '联系人', 'recPerson'],
  ]) {
    const result = await service.list(entity, query);
    const args = calls.at(-1);
    assert.deepEqual(args[2].conditions, [{field_name:field, operator:'contains', value:[id]}]);
    assert.equal(args[4], 20);
    assert.equal(result.hasMore, true);
    assert.equal(result.nextCursor, 'next');
  }
  assert.equal(calls.length, 3);
});

test('禁止无范围关系查询、错误实体及非法主体ID', async () => {
  const service = new ServiceCenterService({search: async () => {throw new Error('不得查询');}});
  await assert.rejects(service.list('partyRelations', {}), /请先选择/);
  await assert.rejects(service.list('projects', {partyId:'recUnit'}), /仅用于/);
  await assert.rejects(service.list('partyRelations', {contactId:'recPerson'}), /仅用于/);
  await assert.rejects(service.list('contactRelations', {contactId:'invalid'}), /标识无效/);
});

test('项目关联仍按项目聚合且保留待核实关系', async () => {
  const service = new ServiceCenterService({
    search: async () => ({items:[{record_id:'recRel',fields:{'所属项目':['recProject'],'联系人':['recPerson'],'关系确认状态':['待核实']}}],has_more:false}),
    batchGet: async () => [],
  });
  const result = await service.list('contactRelations', {projectId:'recProject', all:true});
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].effectiveStatus, '待核实');
});
