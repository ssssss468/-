require('./register-server-ts.cjs');
const assert = require('node:assert/strict');
const { LicenseInputSourceService } = require('../server/modules/delivery/legacy/modules/subsystem/license-input-source.service.ts');
const { licenseSubmissionError } = require('../shared/delivery-source/license-validation.ts');
const { LICENSE_CHANNEL_ADJUST_REASONS } = require('../shared/delivery-source/license.interface.ts');
const lark = require('../server/common/lark-openapi.ts');
const { PgDialect } = require('drizzle-orm/pg-core');
async function main() {
  const originalFetch = global.fetch;
  const originalLark = lark.callLarkJson;
  let calls = 0;
  const db = { select: () => ({ from: () => ({ where: condition => ({
    limit: async () => [{ value: new PgDialect().sqlToQuery(condition).params[0] }],
  }) }) }) };
  const service = new LicenseInputSourceService(db);
  try {
    global.fetch = async (_url, init) => {
      calls++;
      assert.equal(init.method, 'POST');
      assert.equal(init.body, '{}');
      return { ok: true, json: async () => ({ company_list: [{ name: '受控目录单位' }, { name: '受控目录单位' }, { name: '艾科智泊' }] }) };
    };
    const ready = await service.companyOptions();
    assert.deepEqual(ready.items.map(x => x.name), ['受控目录单位', '艾科智泊']);
    assert.equal(ready.source.status, 'ready');
    await service.companyOptions();
    assert.equal(calls, 1);
    assert.equal(await service.resolveServiceCompany('  真实手填单位  '), '真实手填单位');
    assert.equal(calls, 1, 'submission must not wait for unavailable legacy directory');
    assert.equal(await service.resolveServiceCompany('艾科智泊'), '广东艾科智泊科技股份有限公司');
    await assert.rejects(service.resolveServiceCompany(' '), /真实名称/);
    await assert.rejects(service.resolveServiceCompany('x'.repeat(201)), /200/);
    await assert.rejects(service.resolveServiceCompany('单位\n第二行'), /控制字符/);
    global.fetch = async () => { throw new Error('controlled connection failure'); };
    const failure = await service.companyOptions(true);
    assert.equal(failure.source.status, 'unavailable');
    assert.deepEqual(failure.items, []);
    global.fetch = async () => ({ ok: true, json: async () => ({ data: { company_list: [{ name: '重试真实目录形状' }] } }) });
    assert.equal((await service.companyOptions(true)).source.status, 'ready');
    lark.callLarkJson = async (_context, run) => run({ approval: { v4: { approval: {
      get: async request => ({ code: 0, data: { status: 'ACTIVE', form: JSON.stringify(
        request.path.approval_code === 'license_approval_code_regular'
          ? [{ name: '软件类型', option: [{ text: 'ACMS' }, { text: 'MQTT/嵌入式' }, { text: '云门禁' }, { text: '未知数字的软件' }] }]
          : [{ name: '申请功能', option: [{ text: '非艾支付进件入口申请' }, { text: '支付渠道调整申请' }] }],
      ) } }),
    } } } });
    const dict = await service.approvalOptions();
    assert.deepEqual(dict.software_type.map(x => x.id), [0, 2, 8]);
    assert.deepEqual(dict.func_list, ['非艾支付进件入口申请', '支付渠道调整申请']);
    assert.equal(LICENSE_CHANNEL_ADJUST_REASONS[0].label, '开通微信、支付宝无感');
    const base = { apply_type: 2, software_type: 0, seller_user: '销售', pro_name: '子系统',
      subsystem_id: 'base-record', service_company: '真实单位', contract_code: '受控合同',
      time_range: ['2026-12-16', '2026-12-17'], check_func: ['非艾支付进件入口申请'] };
    assert.match(licenseSubmissionError(base), /渠道申请原因/);
    assert.match(licenseSubmissionError({ ...base, channel_apply_reason: 99 }), /渠道申请原因/);
    assert.match(licenseSubmissionError({ ...base, channel_apply_reason: 6 }), /填写/);
    assert.match(licenseSubmissionError({ ...base, channel_apply_reason: 0 }), /上传/);
    assert.match(licenseSubmissionError({ ...base, check_func: ['ACMS/MPGS/RPMS项目上线一点停(2.0)', '其他功能'] }), /不允许/);
    assert.match(licenseSubmissionError({ ...base, service_company: ' ' }), /服务单位/);
    console.log('PASS license inputs: directory parsing/cache/failure/retry, manual real name validation without directory dependency, legacy alias, live-definition option mapping, conditional reasons and exclusivity');
  } finally {
    global.fetch = originalFetch;
    lark.callLarkJson = originalLark;
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
