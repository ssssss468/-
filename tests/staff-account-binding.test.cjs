require('reflect-metadata');
const assert = require('node:assert/strict');
const test = require('node:test');
const larkPath = require.resolve('../dist/server/common/lark-openapi.js');
require(larkPath);
const larkModule = require.cache[larkPath];
require.cache[larkPath] = { ...larkModule, exports: {
  callLarkJson: async (_context, request) => request({
    contact: { user: { get: async (params) => {
      assert.equal(params.params.user_id_type, 'open_id');
      assert.equal(params.path.user_id, 'ou_staff');
      return { code: 0, data: { user: { name: '飞书姓名', open_id: 'ou_staff' } } };
    } } },
  }),
} };
const { StaffAccountsService } = require('../dist/server/modules/service-center/staff-accounts.service.js');
require.cache[larkPath] = larkModule;
const { ServiceCenterService } = require('../dist/server/modules/service-center/service-center.service.js');

test('新增正式服务人员按飞书身份保存，拒绝无绑定和重复绑定', async (t) => {
  const appId = 'cli_staff_test';
  const originalAppId = process.env.LARK_APP_ID;
  process.env.LARK_APP_ID = appId;
  t.after(() => {
    if (originalAppId === undefined) delete process.env.LARK_APP_ID;
    else process.env.LARK_APP_ID = originalAppId;
  });
  let saved;
  const base = {
    async search(entity, fields, filter) {
      assert.equal(entity, 'staff');
      assert.deepEqual(filter.conditions.map((condition) => condition.value[0]), ['123', 'ou_staff']);
      return { items: saved ? [saved] : [] };
    },
    async batchGet(entity, ids) {
      assert.equal(entity, 'providers');
      assert.deepEqual(ids, ['recProvider']);
      return [{ record_id: 'recProvider', fields: {} }];
    },
    async write(entity, fields, id, token) {
      assert.equal(entity, 'staff');
      assert.equal(id, undefined);
      assert.match(token, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
      saved = { record_id: 'recStaff', fields };
      return saved;
    },
  };
  const accounts = new StaffAccountsService({}, {
    async getBatchOpenIds(ids, options) {
      assert.deepEqual(ids, ['123']);
      assert.equal(options.feishuClientId, appId);
      return ['ou_staff'];
    },
  }, base);
  const service = new ServiceCenterService(base, accounts);
  t.mock.method(service, 'get', async () => ({ id: saved.record_id }));
  const body = {
    requestId: '9e0d905f-5cab-4026-8529-c727af6c6d0e',
    values: { 姓名: '输入的姓名', 状态: '在岗', 所属服务商: ['recProvider'] },
  };
  await assert.rejects(service.save('staff', body), /从飞书通讯录选择/);
  await assert.rejects(service.save('staff', { ...body, feishuUserId: '123', values: { 状态: '在岗' } }), /选择所属服务商/);
  assert.equal(saved, undefined);
  assert.deepEqual(await service.save('staff', { ...body, feishuUserId: '123' }), { id: 'recStaff' });
  assert.deepEqual(saved.fields, {
    姓名: '飞书姓名', 状态: '在岗', 所属服务商: ['recProvider'],
    妙搭用户ID: '123', 飞书OpenID: 'ou_staff', 演示数据: false,
  });
  await assert.rejects(service.save('staff', { ...body, feishuUserId: '123' }), /已绑定服务人员/);
});
