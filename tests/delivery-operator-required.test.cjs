require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fields = require('../shared/delivery-source/delivery-fields.ts');
const { DeliveryFieldsService } = require('../server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts');
const valid = {
  contractId: '11111111-1111-4111-8111-111111111111',
  needConstruction: false,
  debugMode: 'none',
  source: { salesName: '隔离销售' },
  values: {
    province: '广东省', city: '佛山市', district: '禅城区',
    serviceAddress: '隔离地址', longitude: 113.1, latitude: 23.0,
    parkingContact: '隔离联系人', parkingContactPhone: '00000000',
  },
};

for (const value of [undefined, '', ' \t\n ']) {
  test('创建与普通资料保存允许运营方缺失或空白 ' + JSON.stringify(value), () => {
    const values = { ...valid.values, operatorInfo: value };
    const created = fields.manualDeliveryCreateSchema.parse({ ...valid, values });
    assert.equal(created.values.operatorInfo, '');
    assert.equal(fields.editableDeliveryFieldValuesSchema.safeParse(values).success, true);
  });
}

test('创建忽略客户端传入的运营方并保留其他字段', () => {
  const created = fields.manualDeliveryCreateSchema.parse({
    ...valid,
    values: { ...valid.values, operatorInfo: '客户端试图填写' },
  });
  assert.equal(created.values.operatorInfo, '');
  assert.equal(created.values.parkingContact, '隔离联系人');
});

test('读取兼容历史空值，运营方不进入执行必填校验', () => {
  assert.equal(fields.readDeliveryFieldValues({}).operatorInfo, '');
  assert.equal(fields.deliveryFieldValuesSchema.parse({ operatorInfo: '' }).operatorInfo, '');
});

test('普通资料保存 trim 并保留2000字边界', () => {
  assert.equal(fields.editableDeliveryFieldValuesSchema.parse({ operatorInfo: ' 管理方 ' }).operatorInfo, '管理方');
  assert.equal(fields.editableDeliveryFieldValuesSchema.safeParse({ operatorInfo: '管'.repeat(2000) }).success, true);
  assert.equal(fields.editableDeliveryFieldValuesSchema.safeParse({ operatorInfo: '管'.repeat(2001) }).success, false);
});

test('普通整单保存按角色字段权限控制运营方修改', async () => {
  const currentValues = fields.readDeliveryFieldValues({ ...valid.values, operatorInfo: '调试服务商已填写' });
  let updatedPatch;
  const service = new DeliveryFieldsService();
  service.context = async () => ({ row: { currentNode: 'acceptance' } });
  service.get = async () => ({ values: currentValues });
  service.db = {
    update: () => ({
      set: patch => ({
        where: () => ({
          returning: async () => {
            updatedPatch = patch;
            return [{ id: 'isolated' }];
          },
        }),
      }),
    }),
  };
  service.support = { writeLog: async () => undefined };
  await assert.rejects(
    service.save('isolated', { revision: 3, values: { ...valid.values, operatorInfo: '' } }, 'isolated-user', []),
    /没有可编辑/,
  );
  await service.save('isolated', { revision: 3, values: { ...valid.values, operatorInfo: '' } }, 'isolated-user');
  assert.equal(updatedPatch.deliveryFields.operatorInfo, '');
  assert.equal(updatedPatch.deliveryRevision, 4);
});
