require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (name, parent, ...rest) {
  if (name.startsWith('@shared/')) name = path.resolve(__dirname, '../dist/shared', name.slice(8));
  return originalResolve.call(this, name, parent, ...rest);
};
const fields = require('../dist/shared/delivery-source/delivery-fields');
const { DeliveryFieldsService } = require('../dist/server/modules/delivery/legacy/modules/ticket/delivery-fields.service');
const valid = {
  contractId: '11111111-1111-4111-8111-111111111111',
  needConstruction: false,
  debugMode: 'none',
  source: { salesName: '隔离销售' },
  values: {
    province: '广东省', city: '佛山市', district: '禅城区',
    serviceAddress: '隔离地址', longitude: 113.1, latitude: 23.0,
    parkingContact: '隔离联系人', parkingContactPhone: '00000000000',
    operatorInfo: '隔离管理单位',
  },
};
for (const value of [undefined, '', ' \t\n ']) {
  test('创建与普通资料保存拒绝缺失或空白运营方 ' + JSON.stringify(value), async () => {
    const values = { ...valid.values, operatorInfo: value };
    const result = fields.manualDeliveryCreateSchema.safeParse({ ...valid, values });
    assert.equal(result.success, false);
    assert.ok(result.error.issues.some(issue => issue.path.join('.') === 'values.operatorInfo'));
    assert.equal(fields.editableDeliveryFieldValuesSchema.safeParse(values).success, false);
    const service = new DeliveryFieldsService();
    service.context = () => assert.fail('非法请求不得触及工单读取或写入');
    await assert.rejects(service.save('isolated', { values }, 'isolated-user'), /请填写运营方\/管理方/);
  });
}
test('读取兼容历史空值，必填不侵入历史及执行schema', () => {
  assert.equal(fields.readDeliveryFieldValues({}).operatorInfo, '');
  assert.equal(fields.deliveryFieldValuesSchema.parse({ operatorInfo: '' }).operatorInfo, '');
});
test('有效创建与编辑均trim并保留2000字边界', () => {
  assert.equal(fields.manualDeliveryCreateSchema.parse({
    ...valid, values: { ...valid.values, operatorInfo: '  隔离管理单位  ' },
  }).values.operatorInfo, '隔离管理单位');
  assert.equal(fields.editableDeliveryFieldValuesSchema.parse({ operatorInfo: ' 管理方 ' }).operatorInfo, '管理方');
  for (const length of [2000, 2001]) {
    const values = { ...valid.values, operatorInfo: '管'.repeat(length) };
    assert.equal(fields.manualDeliveryCreateSchema.safeParse({ ...valid, values }).success, length === 2000);
    assert.equal(fields.editableDeliveryFieldValuesSchema.safeParse(values).success, length === 2000);
  }
});
