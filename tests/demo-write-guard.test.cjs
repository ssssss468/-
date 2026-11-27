require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { BaseRepository } = require('../dist/server/modules/service-center/base.repository.js');

// No credentials and no network writes: only the preflight rejection paths run.
function repository(row) {
  const base = new BaseRepository();
  base.configured = () => true;
  base.writesEnabled = () => true;
  base.demoWritesOnly = () => true;
  base.get = async () => row;
  base.batchGet = async (_key, ids) => ids.map(id => ({ record_id: id, fields: { 演示数据: false } }));
  return base;
}
test('演示模式拒绝新增正式记录或缺少标记的记录', async () => {
  const base = repository();
  await assert.rejects(base.write('projects', { 项目名称: '不可写' }), /正式数据禁止修改/);
  await assert.rejects(base.write('projects', { 演示数据: false }), /正式数据禁止修改/);
});
test('不能通过伪造演示标记更新既有正式记录或未知记录', async () => {
  await assert.rejects(repository({ fields: { 演示数据: false } }).write('projects', { 演示数据: true }, 'recFormal'), /正式数据禁止修改/);
  await assert.rejects(repository().write('projects', { 演示数据: true }, 'recUnknown'), /正式数据禁止修改/);
});
test('不能清除演示标记，也不能关联正式资料', async () => {
  const base = repository({ fields: { 演示数据: true } });
  await assert.rejects(base.write('projects', { 演示数据: false }, 'recDemo'), /正式数据禁止修改/);
  await assert.rejects(base.write('projects', { 演示数据: true, 所属服务网格: ['recFormalGrid'] }), /只能关联演示资料/);
});
test('继承自原记录的正式关联也会拦截，避免反向关联写入', async () => {
  const base = repository({ fields: { 演示数据: true, 所属服务网格: { link_record_ids: ['recFormalGrid'] } } });
  await assert.rejects(base.write('projects', { 项目名称: '仍不可写' }, 'recDemo'), /只能关联演示资料/);
});
