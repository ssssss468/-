require('./register-server-ts.cjs');
const assert = require('node:assert/strict');
const { LicenseInputSourceService } = require('../server/modules/delivery/legacy/modules/subsystem/license-input-source.service.ts');
const { licenseApprovalFieldVisible, licenseApprovalMappedValues, licenseApprovalSubmissionFields } =
  require('../shared/delivery-source/license-approval-fields.ts');
const lark = require('../server/common/lark-openapi.ts');
async function main() {
  let converted = [], callCount = 0;
  const directory = { search: { search: async input => {
    if (input.filters.userParam) {
      assert.equal(input.includeExternalUser, false);
      return { result: { userResult: { items: [
        { employeeID: 'employee-real', miaodaUserID: 'miaoda-1', larkUserID: 73123456, name: { zh_cn: '已核对人员' } },
        { miaodaUserID: 'miaoda-2', larkUserID: 73999999, name: { zh_cn: '需身份转换人员' } },
        { larkUserID: 73777777, name: { zh_cn: '缺真实审批身份' } },
      ] } } };
    }
    return { result: { departmentResult: { items: [
      { openDepartmentID: 'od-verified', departmentID: 999, larkDepartmentID: 888, name: { zh_cn: '目录部门' } },
      { departmentID: 777, larkDepartmentID: 666, name: { zh_cn: '缺真实审批部门身份' } },
    ] } } };
  } } };
  const auth = { getBatchLarkUserIds: async ids => { converted = ids; return ['employee-converted']; } };
  const service = new LicenseInputSourceService({}, directory, auth);
  const users = await service.approvalDirectory('user', '人员');
  assert.deepEqual(converted, ['miaoda-2']);
  assert.deepEqual(users.items.map(option => option.value), ['employee-real', 'employee-converted']);
  assert(!users.items.some(option => /^\d+$/.test(option.value)), 'never substitute global numeric Lark IDs');
  const original = lark.callLarkJson;
  try {
    lark.callLarkJson = async (context, run) => {
      callCount++;
      assert.equal(context.operation, 'contact.v3.department.get');
      return run({ contact: { v3: { department: { get: async request => {
        assert.equal(request.path.department_id, 'od-verified');
        assert.equal(request.params.department_id_type, 'open_department_id');
        return { code: 0, data: { department: { department_id: 'department-real', name: '真实审批部门' } } };
      } } } } });
    };
    const departments = await service.approvalDirectory('department', '部门');
    assert.deepEqual(departments.items, [{ value: 'department-real', label: '真实审批部门' }]);
    assert.equal(callCount, 1);
    lark.callLarkJson = async () => { throw Error('controlled denied contact scope'); };
    await assert.rejects(service.approvalDirectory('department', '部门'), /denied/);
    const fallbackService = new LicenseInputSourceService({}, {
      search: { search: async () => ({ result: { departmentResult: { items: [
        { departmentID: 111, larkDepartmentID: 222, name: { zh_cn: '缺openID部门' } },
      ] } } }) },
    }, auth);
    lark.callLarkJson = async (context, run) => {
      assert.equal(context.operation, 'contact.v3.department.children');
      return run({ contact: { v3: { department: { children: async request => {
        assert.equal(request.params.department_id_type, 'department_id');
        assert.equal(request.path.department_id, '0');
        return { code: 0, data: { has_more: false, items: [
          { department_id: 'dept-real-from-lark', name: '真实目录部门' },
          { department_id: 'dept-deleted', name: '已删除部门', status: { is_deleted: true } },
        ] } };
      } } } } });
    };
    assert.deepEqual((await fallbackService.approvalDirectory('department', '部门')).items,
      [{ value: 'dept-real-from-lark', label: '真实目录部门' }]);
    await assert.rejects(service.approvalDirectory('arbitrary', '部门'), /目录/);
    await assert.rejects(service.approvalDirectory('user', ' '), /请输入/);
  } finally { lark.callLarkJson = original; }
  const fields = [
    { id: 'organization', name: '艾服务申请人所属部门/单位信息', type: 'radioV2', options: [{value:'internal',text:'内部人员'},{value:'dealer',text:'经销商'}] },
    { id: 'feature', name: '申请功能', type: 'checkboxV2', options: [{value:'change-payment',text:'支付渠道调整申请'}] },
    { id: 'reason', name: '支付渠道调整申请原因', type: 'radioV2', options: [{value:'close-other',text:'关闭支付渠道（非艾支付）'}] },
    { id: 'protected', name: '艾服务申请人', type: 'input', options: [] },
  ];
  const payload = { applicant_organization: '内部人员', check_func: ['支付渠道调整申请'], channel_adjust_reason: 3,
    approval_fields: { arbitrary_old_widget: 'stale', organization: 'dealer', protected: 'should never override' } };
  const mapped = licenseApprovalMappedValues(fields, payload);
  assert.equal(mapped.organization, 'dealer');
  assert.deepEqual(mapped.feature, ['change-payment']);
  assert.equal(mapped.reason, 'close-other');
  const condition = value => ({ conditional: 'OR', conditions: [{ conditional: 'AND', expressions: [
    { source_widget: { id: 'organization' }, compare_type: 'is', standard_value: value },
  ] }] });
  assert(licenseApprovalFieldVisible(condition('dealer'), mapped));
  assert(!licenseApprovalFieldVisible(condition('internal'), mapped));
  assert.throws(() => licenseApprovalFieldVisible({ conditional: 'X' }, mapped), /不完整/);
  const submission = licenseApprovalSubmissionFields(fields, payload);
  assert(!('arbitrary_old_widget' in submission));
  assert(!('protected' in submission));
  assert.equal(submission.reason, 'close-other');
  console.log('PASS approval supplementary inputs: real organization search, employee conversion, verified department identity, rejected missing/global IDs, conditions, live option mapping and protected/stale widget filtering');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
