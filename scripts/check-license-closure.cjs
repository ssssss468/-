require('./register-server-ts.cjs');
const assert = require('node:assert/strict');
const { PgDialect } = require('drizzle-orm/pg-core');
const lark = require('../server/common/lark-openapi.ts');
const { licenseSubmissionError } = require('../shared/delivery-source/license-validation.ts');
const { LicenseController } = require('../server/modules/delivery/legacy/modules/subsystem/license.controller.ts');
const { LicenseApprovalService } = require('../server/modules/delivery/legacy/modules/subsystem/license-approval.service.ts');

const common = {
  apply_type: 0, software_type: 0, service_company: '测试服务单位', seller_user: '测试销售', pro_name: '测试子系统',
  related_project_id: 'recProjectFixture', software_system: '停车收费系统',
  subsystem_id: 'cda3cdca-5fca-4213-a1f2-0554941aec9b',
  contract_code: 'DEMO-CONTRACT', resign_type: 0, mac_addr: '00:11:22:33:44:55', expire_time: -1, equipment_brand: 1,
  applicant_unit_name: '内部人员', applicant_departments: [{ larkDepartmentID: 'od_department' }],
  dealer_name: '真实经销商', applicant_contact: '13800000000', follow_up_contact_ids: '123',
  authorization_description: '真实授权说明', check_func: ['ACMS项目上线一点停(3.0)'],
};

async function main() {
  assert.equal(licenseSubmissionError(common), null);
  assert.match(licenseSubmissionError({ ...common, subsystem_id: '' }), /子系统/);
  assert.equal(licenseSubmissionError({ ...common, related_project_id: '' }), null);
  assert.equal(licenseSubmissionError({ ...common, software_system: '' }), null);
  assert.match(licenseSubmissionError({ ...common, contract_code: '' }), /销售合同/);
  assert.match(licenseSubmissionError({ ...common, mac_addr: 'one\ttwo' }), /单个地址/);
  assert.equal(licenseSubmissionError({ ...common, software_type: 10, mac_addr: '' }), null);
  assert.match(licenseSubmissionError({ ...common, software_type: 8 }), /云门禁/);
  assert.equal(licenseSubmissionError({ ...common, equipment_brand: 3 }), null);
  assert.equal(licenseSubmissionError({ ...common, equipment_brand: '' }), null);
  assert.equal(licenseSubmissionError({ ...common, software_type: 11 }), null);
  assert.equal(licenseSubmissionError({ ...common, software_type: 11, channel_result: [{ channel_mac: ' ' }] }), null);
  assert.equal(licenseSubmissionError({ ...common, software_type: 11, channel_result: [{ channel_mac: 'device-1' }] }), null);
  assert.match(licenseSubmissionError({ ...common, apply_type: 1, valid_days: 0 }), /有效天数/);
  assert.equal(licenseSubmissionError({ ...common, apply_type: 1, valid_days: 30 }), null);
  assert.match(licenseSubmissionError({ ...common, resign_type: 1, park_code: '' }), /正式业务车场编码/);
  assert.equal(licenseSubmissionError({ ...common, resign_type: 1, park_code: '2KM4QOOX' }), null);
  assert.match(licenseSubmissionError({ ...common, expire_time: 0, time_range: [] }), /起始时间/);
  assert.match(licenseSubmissionError({ ...common, expire_time: 0, time_range: ['2026-12-17', '2026-12-16'] }), /晚于开始/);
  const platform = { ...common, apply_type: 2, service_company: '测试服务单位',
    time_range: ['2026-12-16', '2026-12-17'], check_func: ['线上支付'],
    salesman_contact_ids: '123', meets_ten_parks: '否', confirmed_open: '是',
    file_list: [{ name: '证明.pdf', url: 'https://files.example.test/proof.pdf', filePath: 'software-licenses/test/proof.pdf', size: 4 }] };
  assert.equal(licenseSubmissionError(platform), null);
  assert.equal(licenseSubmissionError({ ...platform, software_system: '' }), null);
  assert.match(licenseSubmissionError({ ...platform, service_company: '' }), /服务单位/);
  assert.match(licenseSubmissionError({ ...platform, check_func: {} }), /格式/);
  assert.match(licenseSubmissionError({ ...platform, check_func: ['非艾支付支付服务', '线上支付'] }), /单独申请/);
  assert.match(licenseSubmissionError({ ...platform, check_func: ['【付费】支付服务', '线上支付'] }), /单独申请/);
  assert.match(licenseSubmissionError({ ...platform, check_func: ['支付渠道调整申请'], channel_adjust_reason: 5, remark: '原因', file_list: [] }), /申请文件/);
  assert.equal(licenseSubmissionError({ ...platform, check_func: ['支付渠道调整申请'], channel_adjust_reason: 0,
    file_list: [{ name: '证明.pdf', url: 'https://files.example.test/proof.pdf', filePath: 'software-licenses/test/proof.pdf', size: 4 }] }), null);
  const openPlatform = { ...common, apply_type: 3, develop_environment: '正式环境（包含测试环境）',
    project_cooperation_mode: 1, operator_name: '受控运营商', applyCode: 'QA', applyOnlineUrl: 'https://example.invalid/form' };
  assert.equal(licenseSubmissionError(openPlatform), null);
  assert.equal(licenseSubmissionError({ ...openPlatform, software_system: '' }), null);
  assert.equal(licenseSubmissionError({ ...openPlatform, software_type: 11 }), null);
  assert.match(licenseSubmissionError({ ...openPlatform, develop_environment: '' }), /开发环境/);
  assert.match(licenseSubmissionError({ ...openPlatform, project_cooperation_mode: undefined }), /合作模式/);
  assert.match(licenseSubmissionError({ ...openPlatform, operator_name: '' }), /车场运营商/);
  const openPlatformTest = { ...openPlatform, develop_environment: '测试环境', related_project_id: undefined,
    subsystem_id: undefined, contract_code: undefined, software_system: undefined, pro_user: '受控负责人' };
  assert.equal(licenseSubmissionError(openPlatformTest), null);
  assert.equal(licenseSubmissionError({ ...openPlatformTest, seller_user: '' }), null);
  assert.match(licenseSubmissionError({ ...openPlatformTest, pro_user: '' }), /项目负责人/);

  let writes = 0;
  const controller = new LicenseController({ insert() { writes++; throw Error('unexpected write'); } }, {
    approvalCodeFor: async () => '',
  }, undefined, undefined, {
    companyOptions: async () => ({ items: [], source: { status: 'unavailable' } }),
    approvalOptions: async () => ({ software_type: [], func_list: ['受控功能'] }),
  });
  await assert.rejects(controller.submit({ apply_type: 0, pro_name: '只填名称' }, { userContext: { userId: 'tester', userName: '测试员' } }), /软件类型/);
  assert.equal(writes, 0);
  const configuration = await controller.configuration();
  assert.equal(configuration.writesEnabled, false);
  assert.equal(configuration.approvalTypes.length, 4);
  assert(!configuration.message.includes('已接通'));
  assert((await controller.options()).data.func_list.length > 0);

  const dialect = new PgDialect();
  const initial = { id: 'apply-1', feishuInstanceCode: 'instance-old', feishuStatus: 'PENDING', applyStatus: 1 };
  let current = { ...initial };
  let logs = [];
  let failLog = false;
  let onLookup = () => {};
  const db = {
    select: () => ({ from: () => ({ where: async () => [{ ...current }] }) }),
    update: () => ({ set: patch => ({ where: predicate => ({ returning: async () => {
      const { sql, params } = dialect.sqlToQuery(predicate);
      const expected = [current.id, current.feishuInstanceCode, current.applyStatus, current.feishuStatus];
      const matches = params.length === expected.length && params.every((value, index) => value === expected[index]);
      assert(sql.includes('is not distinct from') || sql.includes('IS NOT DISTINCT FROM'));
      if (!matches) return [];
      Object.assign(current, patch);
      return [{ id: current.id }];
    } }) }) }),
    insert: () => ({ values: async entry => {
      if (failLog) throw Error('simulated audit log failure');
      logs.push(entry);
    } }),
    transaction: async operation => {
      const before = { ...current };
      const logCount = logs.length;
      try { return await operation(db); }
      catch (error) { current = before; logs.length = logCount; throw error; }
    },
  };
  lark.callLarkJson = async () => { onLookup(); return { data: { status: 'APPROVED' } }; };
  const approval = new LicenseApprovalService(db, {});
  assert.equal((await approval.syncInstance('apply-1')).changed, true);
  assert.equal(current.applyStatus, 1);
  assert.equal(current.auditStatus, 3);
  assert.equal(logs.length, 1);
  current = { ...initial };
  logs = [];
  onLookup = () => { current = { ...initial, feishuInstanceCode: 'instance-new' }; };
  assert.equal((await approval.syncInstance('apply-1')).status, 'stale');
  assert.equal(current.applyStatus, 1);
  assert.equal(current.feishuInstanceCode, 'instance-new');
  assert.equal(logs.length, 0);
  current = { ...initial };
  onLookup = () => {};
  failLog = true;
  await assert.rejects(approval.syncInstance('apply-1'), /audit log failure/);
  assert.equal(current.applyStatus, 1);
  assert.equal(current.feishuStatus, 'PENDING');
  assert.equal(logs.length, 0);
  failLog = false;
  assert.equal((await approval.syncInstance('apply-1')).changed, true);
  assert.equal(current.applyStatus, 1);
  assert.equal(current.auditStatus, 3);
  assert.equal(logs.length, 1);
  current = { ...initial };
  logs = [];
  onLookup = () => { current = { ...initial, feishuStatus: 'CANCELED', applyStatus: 6 }; };
  assert.equal((await approval.syncInstance('apply-1')).changed, false);
  assert.equal(current.applyStatus, 6);
  assert.equal(logs.length, 0);
  console.log('PASS license closure: shared form/server rejection, conditional fields, valid requests, truthful configuration, available function fallback, stale approval/relaunch and withdrawal protection');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
