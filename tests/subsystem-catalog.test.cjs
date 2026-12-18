require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { SubsystemCatalogService } = require('../dist/server/modules/service-center/subsystem-catalog.service.js');
const { SubsystemController } = require('../dist/server/modules/delivery/legacy/modules/subsystem/subsystem.controller.js');

test('全局目录按项目归属，不提供直接合同关系，授权缺失不阻止展示', async () => {
  const calls = [];
  const base = {
    search: async (key, ...args) => {
      calls.push([key, ...args]);
      if (key === 'projects') return { items: [], has_more: false };
      return { items: [{ record_id: 'recS', fields: {
        '子系统编号': 'SYS-202612-000001', '子系统名称': '新子系统', '业务系统名称': '历史系统',
        '服务地址': '历史地址', '所属项目': [{ id: 'recP' }], '软件类型': 'ACMS',
        '来源parkcode': 'OLD', '创建人': '张三', '创建时间': 1796797425000,
      } }], total: 20413, has_more: true, page_token: 'next' };
    },
    batchGet: async () => [{ record_id: 'recP', fields: { '项目名称': '历史项目' } }],
  };
  const result = await new SubsystemCatalogService(base).list({ cursor: 'current', pageSize: 20, search: 'ACMS' });
  const subsystemCall = calls.find(call => call[0] === 'subsystems');
  assert.ok(subsystemCall);
  assert.equal(subsystemCall[3], 'current');
  assert.equal(subsystemCall[4], 20);
  assert.deepEqual(subsystemCall[2].conditions, [
    { field_name: '演示数据', operator: 'is', value: ['false'] },
    { field_name: '删除标记', operator: 'is', value: ['false'] },
  ]);
  assert.equal(result.total, 20413); assert.equal(result.nextCursor, 'next'); assert.equal(result.hasMore, true);
  assert.equal(Object.hasOwn(result.items[0].values, '关联合同'), false); assert.equal(result.items[0].values['授权有效期'], '');
  assert.equal(result.items[0].values['业务系统parkcode'], ''); assert.equal(result.items[0].values['来源parkcode'], 'OLD');
  assert.equal(result.items[0].values['子系统名称'], '新子系统');
  assert.equal(result.items[0].values['服务地址'], '历史地址');
  assert.equal(result.items[0].values['创建人'], '张三');
  assert.match(result.items[0].values['创建时间'], /^2026-/);
  assert.deepEqual(result.items[0].labels['所属项目'], ['历史项目']);
});

test('项目页和全局目录使用同一套查询，项目过滤不依赖反向字段', async () => {
  let filter;
  const base = { search: async (_k, _f, where) => { filter = where; return { items: [], has_more: false, total: 0 }; }, batchGet: async () => [] };
  await new SubsystemCatalogService(base).list({ projectId: 'recP', status: '待核实' });
  assert.ok(filter.conditions.some(c => c.field_name === '所属项目' && c.value[0] === 'recP'));
  assert.ok(filter.conditions.some(c => c.field_name === '实例核实状态' && c.value[0] === '待核实'));
  await assert.rejects(new SubsystemCatalogService(base).list({ projectId: 'bad' }), /标识无效/);
  await assert.rejects(new SubsystemCatalogService(base).list({ status: '其他' }), /状态无效/);
});

test('列表筛选支持关联项目名称、软件系统和软件类型', async () => {
  let filter;
  const base = {
    search: async (key, _fields, where) => {
      if (key === 'projects') return { items: [{ record_id: 'recP1', fields: { '项目名称': '星河商业中心', '演示数据': false } }], has_more: false };
      filter = where; return { items: [], has_more: false, total: 0 };
    },
    batchGet: async () => [],
  };
  await new SubsystemCatalogService(base).list({
    projectName: '星河', softwareSystem: '停车收费系统', softwareType: 'ACMS',
  });
  assert.ok(filter.conditions.some(c => c.field_name === '软件系统' && c.value[0] === '停车收费系统'));
  assert.ok(filter.conditions.some(c => c.field_name === '软件类型' && c.value[0] === 'ACMS'));
  assert.ok(filter.children.some(child => child.conditions.some(c => c.field_name === '所属项目' && c.value[0] === 'recP1')));
  await assert.rejects(new SubsystemCatalogService(base).list({ softwareSystem: '不存在' }), /软件系统无效/);
});

test('管理读取仍用Base，创建/编辑/变更项目/删除委托服务', async () => {
  const queries = [], creates = [], updates = [], changes = [], deletes = [];
  const controller = new SubsystemController(
    { list: async q => { queries.push(q); return { items: [], hasMore: false, warnings: [] }; } },
    { options: async q => ({ readOnly: false, search: q.search }), create: async (body, user, name) => { creates.push({ body, user, name }); return { number: 'SYS-202612-000001' }; } },
    {
      update: async (id, body) => { updates.push({ id, body }); return { record: { id } }; },
      changeProject: async (id, body) => { changes.push({ id, body }); return { record: { id } }; },
      remove: async id => { deletes.push(id); return { success: true }; },
    });
  await controller.list({ demo: true, pageSize: 20 }); assert.equal(queries[0].demo, false);
  assert.deepEqual(await controller.create({ userContext: { userId: 'actor', userName: '操作人' } }, { projectId: 'recP' }), { number: 'SYS-202612-000001' });
  assert.deepEqual(creates, [{ body: { projectId: 'recP' }, user: 'actor', name: '操作人' }]);
  assert.deepEqual(await controller.update('recS', { name: '改名' }), { record: { id: 'recS' } });
  assert.deepEqual(updates, [{ id: 'recS', body: { name: '改名' } }]);
  assert.deepEqual(await controller.changeProject('recS', { projectId: 'recP' }), { record: { id: 'recS' } });
  assert.deepEqual(changes, [{ id: 'recS', body: { projectId: 'recP' } }]);
  assert.deepEqual(await controller.remove('recS'), { success: true });
  assert.deepEqual(deletes, ['recS']);
  assert.deepEqual(await controller.options({ search: '项目' }), { readOnly: false, search: '项目' });
});

test('编号搜索只对文本字段模糊匹配，软件系统单选用明确选项查询', async () => {
  let filter;
  const base = {
    search: async (key, _fields, where) => {
      if (key === 'projects') return { items: [], has_more: false };
      filter = where; return { items: [], has_more: false, total: 0 };
    },
    batchGet: async () => [],
  };
  const service = new SubsystemCatalogService(base); await service.list({ search: 'SYS-202612-000001' });
  assert.ok(!filter.children[0].conditions.some(c => c.field_name === '软件系统'));
  assert.ok(filter.children[0].conditions.some(c => c.field_name === '子系统编号' && c.operator === 'contains'));
  assert.ok(filter.children[0].conditions.some(c => c.field_name === '子系统名称' && c.operator === 'contains'));
  assert.ok(filter.children[0].conditions.some(c => c.field_name === '服务地址' && c.operator === 'contains'));
  await service.list({ search: '停车' });
  assert.deepEqual(filter.children[0].conditions.filter(c => c.field_name === '软件系统'), [
    { field_name: '软件系统', operator: 'is', value: ['停车收费系统'] },
    { field_name: '软件系统', operator: 'is', value: ['路边停车系统'] },
  ]);
});
