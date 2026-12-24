require('../scripts/register-server-ts.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { licenseSubmissionError, licenseErpAvailable, exclusiveFunction, needsCloudChannels } = require('../shared/delivery-source/license-validation.ts');
const { licenseAuthorizationError } = require('../shared/delivery-source/license-authorization.ts');
const { LicenseMaterialsService } = require('../server/modules/delivery/legacy/modules/subsystem/license-materials.service.ts');
const { LicenseSubsystemSourceService } = require('../server/modules/delivery/legacy/modules/subsystem/license-subsystem-source.service.ts');
const { LicenseController } = require('../server/modules/delivery/legacy/modules/subsystem/license.controller.ts');
const { LicenseInputSourceService } = require('../server/modules/delivery/legacy/modules/subsystem/license-input-source.service.ts');
const base = { apply_type: 0, software_type: 7, subsystem_id: 'recQA', pro_name: '测试场', contract_code: 'C1',
  seller_user: '销售', service_company: '单位', park_code: 'P1', resign_type: 0, expire_time: -1, remark: '原因' };
const platform = { ...base, apply_type: 2, check_func: ['AB补录功能'], time_range: ['2026-12-24', '2026-12-25'] };

test('17种软件均按表格区分强制和仅标星，并覆盖4种期限', () => {
  for (let id = 0; id < 17; id++) {
    const request = { ...base, software_type: id };
    if ([0, 1].includes(id)) request.mac_addr = '001122334455';
    if (id === 1) request.mpgsType = 3;
    if (id === 8) request.cloudAccesstype = 4;
    if (id === 5) request.pro_sno = 'P600';
    if (id === 2) request.channel_result = [{ id: '1', channel_mac: '001122334455' }];
    assert.equal(licenseSubmissionError(request), null);
    for (const valid_days of [7, 15, 30, 60])
      assert.equal(licenseSubmissionError({ ...request, apply_type: 1, valid_days }), null);
    assert.equal(licenseSubmissionError({ ...platform, software_type: id }), null);
  }
  assert.match(licenseSubmissionError({ ...base, software_type: 2 }), /通道/);
  assert.match(licenseSubmissionError({ ...base, software_type: 2, channel_result: [{}] }), /不能为空/);
  assert.match(licenseSubmissionError({ ...base, remark: '字'.repeat(201) }), /200/);
  assert.match(licenseAuthorizationError({ request_id: '0123456789abcdef' }, { channel_result: [] }, 1, 11), /授权文件/);
});

test('同日、失效日期、空功能、仅文字和错误多选拦截', () => {
  for (const range of [['2026-12-24','2026-12-24'],['2026-02-30','2026-03-04'],['2026-12-24T08:00','2026-12-24T19:00']]) {
    assert.match(licenseSubmissionError({ ...platform, time_range: range }), /结束日期/);
    assert.match(licenseSubmissionError({ ...base, expire_time: 0, time_range: range }), /结束日期/);
  }
  assert.match(licenseSubmissionError({ ...platform, check_func: [], other_func_name: '自定义' }), /选择申请功能/);
  assert.equal(licenseSubmissionError({ ...platform, check_func: ['非艾支付进件入口申请'], channel_apply_reason: 0 }), null);
  for (const name of ['非艾支付渠道申请','非艾支付进件入口申请','支付渠道调整申请','【付费】支付服务','【付费】智泊巡检','【付费】云托管服务（旗舰版)']) {
    assert(exclusiveFunction(name));
    assert.match(licenseSubmissionError({ ...platform, check_func: [name, '其他功能'] }), /单独申请/);
  }
  assert(licenseErpAvailable(7, ['【付费】视频监控平台服务接入(7天)']));
  for (let id=0; id<17; id++) {
    assert.equal(needsCloudChannels(id, 'P', ['【付费】云托管服务（旗舰版)']), [0, 3, 7].includes(id));
    assert(!needsCloudChannels(id, '', ['【体验】云托管服务']));
  }
});

test('开放测试仅填负责人、运营商、合作模式和申请资料，不要求合同销售', async () => {
  const v = { apply_type: 3, software_type: 0, pro_name: '测试场', develop_environment: '测试环境', pro_user: '负责人',
    operator_name: '运营商', project_cooperation_mode: 1, applyCode: 'A', applyOnlineUrl: 'https://example.invalid/apply' };
  assert.equal(licenseSubmissionError(v), null);
  for (const key of Object.keys(v)) assert(licenseSubmissionError({ ...v, [key]: '' }), key);
  const service = new LicenseMaterialsService();
  service.request = async () => ({ applyCode: '123', applyOnlineUrl: 'javascript:invalid' });
  await assert.rejects(service.openApplication(), /有效申请码/);
});

test('ERP分录、数量和移动云对讲的通道明细以服务端回读为准', async () => {
  const service = new LicenseMaterialsService({ validateSelected: async (park, ids) => {
    assert.equal(park, 'P1'); assert.deepEqual(ids, ['a', 'b']);
    return ids.map(id => ({ id, name: '通道' + id, code: 'ABC' + id }));
  } });
  service.request = async () => ({ data: [{ FSaleOrderEntry_FEntryID: 10, FMaterialId: 'M', FMaterialName: '移动云对讲', F_ora_Text: 'SO1', FRemainOutQty: 2 }] });
  const row = { entry_id: '10', useQuantity: 99, selectedChannels: ['a','b'], erp_number: '伪造编号' };
  const v = { ...platform, check_func: ['【付费】移动云对讲功能'], erp_order_list: [row] };
  const [verified] = await service.verifyOrders(v);
  assert.equal(verified.erp_number, 'SO1'); assert.equal(verified.channel_code, 'ABCa、ABCb'); assert.equal(verified.use_count, 2);
  await assert.rejects(service.verifyOrders({ ...v, erp_order_list: [{ ...row, entry_id: '20' }] }), /失效/);
  await assert.rejects(service.verifyOrders({ ...v, erp_order_list: [row, row] }), /重复/);
});

test('换合同按审核状态检查，销售负责人始终来自原档案', async () => {
  const source = new LicenseSubsystemSourceService(null, null, null, { search: async code => ({ items: [{ docNo: code, approvalStatus: code, salesName: '合同销售' }] }) });
  source.context = async () => ({ seller_user: '档案销售', contracts: [] });
  const v = await source.contractFields('recQA', 'C');
  assert.equal(v.seller_user, '档案销售'); assert.equal(v.contract_seller, '合同销售');
  await assert.rejects(source.contractFields('recQA','B'), /未通过/);
  source.context = async () => ({ seller_user: '', contracts: [] });
  await assert.rejects(source.contractFields('recQA','C'), /销售负责人/);
});

test('经销商读取人员或所属服务商类型，特批预检和提交均锁定30天', async () => {
  const query = { select(){return this}, from(){return this}, leftJoin(){return this}, where(){return this}, limit: async () => [{ type: 'dealer_service' }] };
  const input = new LicenseInputSourceService(query);
  const ctl = new LicenseController({}, {}, null, { verify: async () => [] }, input);
  ctl.checkedSources = async body => {
    assert.equal(body.valid_days, 30);
    assert.equal(Date.parse(body.time_to) - Date.parse(body.time_from), 30 * 86400000);
    throw Error('已核对天数');
  };
  const req = { userContext: { userId: 'fixture' } };
  for (const method of ['approvalPreflight','submit'])
    await assert.rejects(ctl[method]({ ...base, apply_type: 1, valid_days: 7 }, req), /已核对天数/);
});
