require('../scripts/register-server-ts.cjs');
require('reflect-metadata');
const test = require('node:test');
const assert = require('node:assert/strict');
const { fixture, now } = require('../scripts/check-debugging-inspection-service.cjs');
const { readDeliveryFieldValues } = require('../shared/delivery-source/delivery-fields.ts');

function setup(options = {}) {
  const current = fixture({ state: options.state ?? {} });
  current.row.ticketType = 'delivery';
  current.row.status = options.status ?? 'pending_subsystem';
  current.row.deliveryFields = {
    ...current.fieldDoc.values,
    operatorInfo: options.operatorInfo ?? '历史运营方',
  };
  Object.defineProperty(current.fieldDoc, 'revision', { get: () => current.row.deliveryRevision });
  Object.defineProperty(current.fieldDoc.values, 'operatorInfo', {
    get: () => readDeliveryFieldValues(current.row.deliveryFields).operatorInfo,
  });
  return current;
}

test('当前调试人可在待关联子系统和审批等待时保存运营方并回显新版本', async () => {
  for (const status of ['pending_subsystem', 'pending_debug_approval']) {
    const current = setup({ status });
    const before = structuredClone(current.row.deliveryFields);
    const result = await current.service.saveOperatorInfo(current.row.id, {
      revision: 0,
      value: '  调试服务商确认的运营方  ',
    }, 'worker');
    assert.equal(result.revision, 1);
    assert.equal(result.fields.values.operatorInfo, '调试服务商确认的运营方');
    assert.equal(current.row.deliveryRevision, 1);
    assert.deepEqual({
      ...current.row.deliveryFields,
      operatorInfo: before.operatorInfo,
    }, before);
    assert.equal(current.logs[0].action, 'debugging_operator_info');
    assert.match(current.logs[0].content, /历史运营方 → 调试服务商确认的运营方/);
  }
});

test('协助、施工、未派单身份及终态或已提交调试不能写入', async () => {
  for (const user of ['assistant', 'other']) {
    const current = setup();
    const revision = current.row.deliveryRevision;
    await assert.rejects(
      current.service.saveOperatorInfo(current.row.id, { revision, value: '越权' }, user),
      /仅本工单调试服务商/,
    );
    assert.equal(current.row.deliveryRevision, revision);
  }
  for (const options of [
    { status: 'completed' },
    { status: 'pending_customer_acceptance', state: { receiptAt: now } },
  ]) {
    const current = setup(options);
    await assert.rejects(
      current.service.saveOperatorInfo(current.row.id, { revision: 0, value: '不可写' }, 'worker'),
      /当前调试资料仅可查看|运营方\/管理方仅可查看/,
    );
    assert.equal(current.row.deliveryRevision, 0);
  }
});

test('陈旧版本和超长值失败时不覆盖，空值可主动保存', async () => {
  const stale = setup();
  await assert.rejects(
    stale.service.saveOperatorInfo(stale.row.id, { revision: 3, value: '陈旧修改' }, 'worker'),
    /刷新后重试/,
  );
  assert.equal(stale.row.deliveryFields.operatorInfo, '历史运营方');
  assert.equal(stale.logs.length, 0);

  const tooLong = setup();
  await assert.rejects(
    tooLong.service.saveOperatorInfo(tooLong.row.id, { revision: 0, value: '管'.repeat(2001) }, 'worker'),
    /最多2000字/,
  );
  assert.equal(tooLong.row.deliveryFields.operatorInfo, '历史运营方');

  const empty = setup();
  const result = await empty.service.saveOperatorInfo(empty.row.id, { revision: 0, value: '  ' }, 'worker');
  assert.equal(result.fields.values.operatorInfo, '');
  assert.equal(empty.row.deliveryRevision, 1);
});
