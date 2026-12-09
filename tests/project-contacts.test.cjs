require('reflect-metadata');
const assert = require('node:assert/strict');
const test = require('node:test');
const { ServiceCenterService } = require('../dist/server/modules/service-center/service-center.service.js');

const requestId = '96c62189-34ed-4b1e-a18f-abb33625aed6';
const phone = '13800138000';
const nextPhone = '13900139000';
const contact = { record_id: 'recContact', fields: { 姓名: '联系人甲', 电话: phone, 状态: '有效' } };
const project = { record_id: 'recProject', fields: { 项目名称: '项目甲' } };
const relation = { record_id: 'recRelation', fields: { 所属项目: [project.record_id], 联系人: [contact.record_id] } };

function fixture(t, existing) {
  const rows = { projects: [project], contacts: existing ? [contact] : [], contactRelations: existing ? [relation] : [] };
  const writes = [];
  const base = {
    async get(key, id) { return rows[key].find((item) => item.record_id === id); },
    async batchGet(key, ids) { return rows[key].filter((item) => ids.includes(item.record_id)); },
    async search(key, fields, filter) {
      return { items: rows[key].filter((item) => filter.conditions.every((condition) => {
        const value = item.fields[condition.field_name];
        return Array.isArray(value) ? value.includes(condition.value[0]) : value === condition.value[0];
      })) };
    },
    async write(key, fields, id) {
      const row = { record_id: id ?? (key === 'contacts' ? contact.record_id : relation.record_id), fields };
      writes.push([key, row]);
      if (!id) rows[key].push(row);
      return row;
    },
  };
  const service = new ServiceCenterService(base);
  t.mock.method(service, 'get', async (_key, id) => ({ id }));
  return { service, writes, base };
}

test('在项目内新增联系人，保存正式手机号并建立项目关联', async (t) => {
  const { service, writes } = fixture(t, false);
  const body = { requestId, values: { 所属项目: ['recProject'], 关系确认状态: '有效' },
    projectContact: { name: '联系人甲', phone: '138 0013 8000' } };
  assert.deepEqual(await service.save('contactRelations', body), { id: 'recRelation' });
  assert.equal(writes[0][1].fields['电话'], phone);
  assert.deepEqual(writes[1][1].fields['联系人'], ['recContact']);
  assert.equal(writes[1][1].fields['关系名称'], '联系人甲 · 项目甲');
  await assert.rejects(service.save('contactRelations', body), /已关联当前项目/);
  assert.equal(writes.length, 2);
});

test('项目联系人手机号只更新到该关系原本关联的联系人档案', async (t) => {
  const { service, writes } = fixture(t, true);
  await service.save('contactRelations', { requestId, values: {}, projectContact: { phone: nextPhone } }, relation.record_id);
  assert.deepEqual(writes[0], ['contacts', { record_id: 'recContact', fields: { 电话: nextPhone } }]);
  assert.deepEqual(writes[1][1].fields['联系人'], ['recContact']);
});

test('联系人已新增但关联写入失败，重试会沿用已创建的联系人', async (t) => {
  const { service, writes, base } = fixture(t, false);
  const write = base.write;
  let rejected = false;
  t.mock.method(base, 'write', async (key, ...rest) => {
    if (key === 'contactRelations' && !rejected) {
      rejected = true;
      throw Error('临时写入失败');
    }
    return write(key, ...rest);
  });
  const body = { requestId, values: { 所属项目: ['recProject'], 关系确认状态: '有效' },
    projectContact: { name: '联系人甲', phone } };
  await assert.rejects(service.save('contactRelations', body), /临时写入失败/);
  assert.deepEqual(await service.save('contactRelations', body), { id: 'recRelation' });
  assert.deepEqual(writes.map(([key]) => key), ['contacts', 'contactRelations']);
});
