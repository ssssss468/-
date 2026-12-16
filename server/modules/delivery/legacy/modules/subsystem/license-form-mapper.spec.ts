import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildLicenseApprovalForm,
  missingRequiredLicenseWidgets,
  parseApprovalForm,
} from './license-form-mapper.ts';

function widget(
  name: string,
  type: string,
  required = false,
  options?: Array<{ value: string; text: string }>,
) {
  return {
    id: `widget-${name.replace(/[^\w\u4e00-\u9fa5]+/g, '_')}`,
    name,
    type,
    required,
    visible: true,
    option: options,
  };
}

const softwareOptions = [
  { value: 'regular-acms', text: 'ACMS' },
  { value: 'regular-mqtt', text: 'MQTT/嵌入式' },
];
const regularWidgets = [
  widget('流水号', 'serialNumber'),
  widget('艾服务订单编号', 'input'),
  widget('艾服务申请人', 'input', true),
  widget('艾服务申请人所属部门/单位信息', 'radioV2', true, [
    { value: 'unit-1', text: '总部' },
  ]),
  widget('部门', 'department', true),
  widget('经销商名称', 'input', true),
  widget('艾服务申请人联系方式', 'input', true),
  widget('艾服务单据创建时间日期', 'date', true),
  widget('项目名称', 'input', true),
  widget('软件类型', 'radioV2', true, softwareOptions),
  widget('申请功能', 'checkboxV2', true, [
    { value: 'func-1', text: '线上支付' },
    { value: 'func-2', text: '电子发票' },
  ]),
  widget('非艾支付渠道申请/进件入口申请原因', 'radioV2', true, [
    { value: 'channel-reason-1', text: '集团指定支付渠道' },
  ]),
  widget('支付渠道调整申请原因', 'radioV2', true, [
    { value: 'adjust-reason-1', text: '集团指定支付渠道' },
  ]),
  widget('关联小程序类型', 'radioV2', true, [
    { value: 'program-ake', text: '艾科小程序' },
  ]),
  widget('销售负责人', 'input'),
  widget('服务单位', 'input', true),
  widget('车场编码', 'input'),
  widget('合同编号', 'input'),
  widget('合同客户名', 'input'),
  widget('合同项目名', 'input', true),
  widget('业务员', 'input'),
  {
    ...widget('ERP订单明细', 'fieldList', true),
    children: [
      widget('ERP单号', 'input'),
      widget('物料名称', 'input'),
      widget('通道名称', 'input'),
      widget('使用数量', 'input'),
    ],
  },
  {
    ...widget('云车场通道明细', 'fieldList', true),
    children: [
      widget('通道名称', 'input'),
      widget('MAC地址', 'input'),
    ],
  },
  widget('DateInterval', 'dateInterval', true),
  widget('日常跟进人员', 'contact', true),
  widget('申请文件', 'attachmentV2'),
  widget('合同总金额', 'amount'),
  widget('发货总金额', 'amount'),
  widget('累计合同收款金额', 'amount'),
  widget('验收时间', 'date'),
  widget('付款方式', 'input'),
  widget('备注', 'textarea'),
  widget('项目负责人', 'input'),
  widget('艾服务销售负责人审批意见', 'input'),
  widget('授权附件', 'attachmentV2'),
  widget('授权说明', 'textarea', true),
];

const platformWidgets = [
  widget('流水号', 'serialNumber'),
  widget('艾服务订单编号', 'input'),
  widget('艾服务申请人', 'input', true),
  widget('艾服务申请人所属部门/单位信息', 'input', true),
  widget('艾服务申请人联系方式', 'input', true),
  widget('艾服务单据创建时间日期', 'date', true),
  widget('艾服务销售负责人审批意见', 'input'),
  widget('开发环境', 'radioV2', true, [{ value: 'env-production', text: '正式环境（包含测试环境）' }]),
  widget('项目名称', 'input', true),
  widget('软件类型', 'radioV2', true, [{ value: 'platform-acms', text: 'ACMS' }]),
  widget('销售负责人', 'input'),
  widget('车场编码', 'input'),
  widget('项目负责人', 'input'),
  widget('合同编号', 'input'),
  widget('车场运营商名称', 'input'),
  widget('项目合作模式', 'radioV2', true, [{ value: 'coop-sale', text: '设备买卖' }]),
  widget('备注', 'textarea'),
  widget('申请文件链接', 'input', true),
  widget('是否达到10个车场', 'radioV2', true, [{ value: 'ten-yes', text: '是' }]),
  widget('业务员', 'contact', true),
  widget('是否确认开通', 'radioV2', true, [{ value: 'confirm-yes', text: '是' }]),
  widget('授权说明', 'textarea', true),
];

const regularContext = {
  fields: {
    license_code: 'L20261216001',
    apply_user_name: '苏柳方',
    applicant_unit_name: '总部',
    applicant_department_id: 'od-department',
    dealer_name: '真实经销商',
    apply_user_phone: '13800000000',
    created_at: '2026-12-16T10:20:00+08:00',
    related_project_name: '真实项目',
    software_type_name: 'MQTT / 嵌入式',
    check_func: ['线上支付', '电子发票'],
    channel_apply_reason_name: '集团指定支付渠道',
    channel_adjust_reason_name: '集团指定支付渠道',
    programs_type: '艾科小程序',
    seller_user: '销售负责人',
    service_company: '真实服务单位',
    park_code: 'PARK001',
    contract_code: 'AKE-001',
    contract_customer: '真实客户',
    contract_pro_name: 'ERP项目',
    erp_order_rows: [{
      erp_number: 'ERP-001',
      material_name: '真实物料',
      channel_name: '真实通道',
      use_count: 2,
    }],
    channel_rows: [{ channel_name: '真实通道', channel_mac: '00:11:22:33:44:55' }],
    time_range: ['2026-12-01', '2026-12-10'],
    contract_total_amount: { value: 1000.5, currency: 'CNY' },
    delivery_total_amount: 900,
    contract_received_amount: 800,
    acceptance_date: '2026-12-11',
    payment_method: '分期',
    remark: '真实备注',
    pro_user: '项目负责人',
    sales_approval_opinion: '同意',
    authorization_description: '真实授权说明',
  },
  contacts: { 日常跟进人员: ['user-1'] },
  departments: { 部门: ['od-department'] },
  attachments: {
    "申请文件": ['file-code-1'],
    "授权附件": ['file-code-2'],
  },
};

const platformContext = {
  fields: {
    license_code: 'L20261216002',
    apply_user_name: '苏柳方',
    applicant_unit_name: '总部',
    apply_user_phone: '13800000000',
    created_at: '2026-12-16T10:20:00+08:00',
    develop_environment: '正式环境（包含测试环境）',
    related_project_name: '真实项目',
    software_type_name: 'ACMS',
    seller_user: '销售负责人',
    park_code: 'PARK001',
    pro_user: '项目负责人',
    contract_code: 'AKE-001',
    operator_name: '车场运营商',
    sales_approval_opinion: '同意',
    project_cooperation_mode_name: '设备买卖',
    remark: '真实备注',
    apply_file_link: 'https://example.test/license.pdf',
    meets_ten_parks_name: '是',
    confirmed_open_name: '是',
    authorization_description: '真实授权说明',
  },
  contacts: { 业务员: ['user-2'] },
};

describe('license approval form mapping', () => {
  it('parses the production form JSON', () => {
    const parsed = parseApprovalForm(JSON.stringify(regularWidgets));
    assert.equal(parsed.length, 36);
    assert.equal(parsed[9].name, '软件类型');
  });

  it('maps every supported regular production widget by name', () => {
    assert.equal(regularWidgets.length, 36);
    assert.deepEqual(
      regularWidgets.map(({ name, type, required }) => ({ name, type, required })),
      [
        { name: '流水号', type: 'serialNumber', required: false },
        { name: '艾服务订单编号', type: 'input', required: false },
        { name: '艾服务申请人', type: 'input', required: true },
        { name: '艾服务申请人所属部门/单位信息', type: 'radioV2', required: true },
        { name: '部门', type: 'department', required: true },
        { name: '经销商名称', type: 'input', required: true },
        { name: '艾服务申请人联系方式', type: 'input', required: true },
        { name: '艾服务单据创建时间日期', type: 'date', required: true },
        { name: '项目名称', type: 'input', required: true },
        { name: '软件类型', type: 'radioV2', required: true },
        { name: '申请功能', type: 'checkboxV2', required: true },
        { name: '非艾支付渠道申请/进件入口申请原因', type: 'radioV2', required: true },
        { name: '支付渠道调整申请原因', type: 'radioV2', required: true },
        { name: '关联小程序类型', type: 'radioV2', required: true },
        { name: '销售负责人', type: 'input', required: false },
        { name: '服务单位', type: 'input', required: true },
        { name: '车场编码', type: 'input', required: false },
        { name: '合同编号', type: 'input', required: false },
        { name: '合同客户名', type: 'input', required: false },
        { name: '合同项目名', type: 'input', required: true },
        { name: '业务员', type: 'input', required: false },
        { name: 'ERP订单明细', type: 'fieldList', required: true },
        { name: '云车场通道明细', type: 'fieldList', required: true },
        { name: 'DateInterval', type: 'dateInterval', required: true },
        { name: '日常跟进人员', type: 'contact', required: true },
        { name: '申请文件', type: 'attachmentV2', required: false },
        { name: '合同总金额', type: 'amount', required: false },
        { name: '发货总金额', type: 'amount', required: false },
        { name: '累计合同收款金额', type: 'amount', required: false },
        { name: '验收时间', type: 'date', required: false },
        { name: '付款方式', type: 'input', required: false },
        { name: '备注', type: 'textarea', required: false },
        { name: '项目负责人', type: 'input', required: false },
        { name: '艾服务销售负责人审批意见', type: 'input', required: false },
        { name: '授权附件', type: 'attachmentV2', required: false },
        { name: '授权说明', type: 'textarea', required: true },
      ],
    );
    assert.deepEqual(missingRequiredLicenseWidgets(regularWidgets.map(item => ({
      ...item,
      visible: false,
    }))), []);

    const form = buildLicenseApprovalForm(regularWidgets, {}, regularContext);
    assert.equal(form.length, 35);
    const byName = new Map(form.map(value => [value.id, value]));
    assert.deepEqual(byName.get('widget-软件类型'), {
      id: 'widget-软件类型',
      type: 'radioV2',
      value: 'regular-mqtt',
    });
    assert.deepEqual(byName.get('widget-申请功能'), {
      id: 'widget-申请功能',
      type: 'checkboxV2',
      value: ['func-1', 'func-2'],
    });
    assert.deepEqual(byName.get('widget-部门'), {
      id: 'widget-部门',
      type: 'department',
      value: [{ open_id: 'od-department' }],
    });
    assert.deepEqual(byName.get('widget-日常跟进人员'), {
      id: 'widget-日常跟进人员',
      type: 'contact',
      value: ['user-1'],
    });
    assert.deepEqual(byName.get('widget-ERP订单明细'), {
      id: 'widget-ERP订单明细',
      type: 'fieldList',
      value: [['ERP-001', '真实物料', '真实通道', '2']],
    });
    assert.deepEqual(byName.get('widget-云车场通道明细'), {
      id: 'widget-云车场通道明细',
      type: 'fieldList',
      value: [['真实通道', '00:11:22:33:44:55']],
    });
    assert.deepEqual(byName.get('widget-DateInterval'), {
      id: 'widget-DateInterval',
      type: 'dateInterval',
      value: {
        start: '2026-12-01T00:00:00.000Z',
        end: '2026-12-10T00:00:00.000Z',
        interval: 9,
      },
    });
    assert.deepEqual(byName.get('widget-合同总金额'), {
      id: 'widget-合同总金额',
      type: 'amount',
      value: 1000.5,
      currency: 'CNY',
    });
    assert.deepEqual(byName.get('widget-申请文件'), {
      id: 'widget-申请文件',
      type: 'attachmentV2',
      value: ['file-code-1'],
    });
    assert.equal(
      missingRequiredLicenseWidgets(regularWidgets, new Set(form.map(value => value.id))).length,
      0,
    );
  });

  it('maps every supported platform production widget by name', () => {
    assert.equal(platformWidgets.length, 22);
    const form = buildLicenseApprovalForm(platformWidgets, {}, platformContext);
    assert.equal(form.length, 21);
    const byName = new Map(form.map(value => [value.id, value]));
    assert.deepEqual(byName.get('widget-软件类型'), {
      id: 'widget-软件类型',
      type: 'radioV2',
      value: 'platform-acms',
    });
    assert.deepEqual(byName.get('widget-业务员'), {
      id: 'widget-业务员',
      type: 'contact',
      value: ['user-2'],
    });
    assert.equal(
      missingRequiredLicenseWidgets(platformWidgets, new Set(form.map(value => value.id))).length,
      0,
    );
  });

  it('reports every missing required production widget without placeholders', () => {
    const missing = missingRequiredLicenseWidgets(regularWidgets);
    assert.ok(missing.includes('艾服务申请人所属部门/单位信息'));
    assert.ok(missing.includes('部门'));
    assert.ok(missing.includes('经销商名称'));
    assert.ok(missing.includes('艾服务申请人联系方式'));
    assert.ok(missing.includes('艾服务单据创建时间日期'));
    assert.ok(missing.includes('项目名称'));
    assert.ok(missing.includes('软件类型'));
    assert.ok(missing.includes('申请功能'));
    assert.ok(missing.includes('ERP订单明细'));
    assert.ok(missing.includes('云车场通道明细'));
    assert.ok(missing.includes('DateInterval'));
    assert.ok(missing.includes('日常跟进人员'));
    assert.ok(missing.includes('授权说明'));
    assert.equal(missing.includes('流水号'), false);
    assert.throws(() => buildLicenseApprovalForm(regularWidgets, {}), /缺少真实来源/);
  });
});
