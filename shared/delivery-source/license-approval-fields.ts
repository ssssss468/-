import {
  LICENSE_APPLY_TYPE_FALLBACK, LICENSE_BRAND_OPTIONS, LICENSE_CLOUD_OPTIONS, LICENSE_DAY_OPTIONS,
  LICENSE_EXPIRY_OPTIONS, LICENSE_MPGS_OPTIONS, LICENSE_REG_TYPE_FALLBACK,
  LICENSE_CHANNEL_ADJUST_REASONS, LICENSE_CHANNEL_APPLY_REASONS, LICENSE_SOFTWARE_TYPE_KNOWN,
  licenseCoopModeLabel,
} from './license.interface';

export interface LicenseApprovalField {
  id: string;
  name: string;
  type: string;
  required?: boolean;
  visible?: boolean;
  multiple?: boolean;
  options: Array<{ value: string; text: string }>;
  displayCondition?: unknown;
  children?: LicenseApprovalField[];
}

export interface LicenseApprovalDefinition {
  approvalName: string;
  fields: LicenseApprovalField[];
  warnings: string[];
}

const normalized = (value: unknown) => String(value ?? '').replace(/\s/g, '')
  .replace(/（/g, '(').replace(/）/g, ')').replace(/，/g, ',');
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value)
  ? value as Record<string, unknown> : {};

/** 已有业务字段保持其界面，只把可确定的值转换为当前审批选项。 */
export function licenseApprovalMappedValues(fields: LicenseApprovalField[], payload: Record<string, unknown>) {
  const business: Record<string, unknown> = {
    '申请类型': LICENSE_APPLY_TYPE_FALLBACK.find(option => option.id === payload.apply_type)?.name,
    '艾服务申请人所属部门/单位信息': payload.applicant_organization,
    '部门': payload.applicant_department_ids,
    '经销商名称': payload.applicant_dealer_name,
    '艾服务申请人联系方式': payload.applicant_phone,
    '开发环境': payload.develop_environment,
    '项目名称': payload.related_project_name ?? payload.pro_name,
    '软件类型': LICENSE_SOFTWARE_TYPE_KNOWN.find(option => option.id === payload.software_type)?.name,
    'MPGS类型': LICENSE_MPGS_OPTIONS.find(option => option.value === payload.mpgsType)?.label,
    '云门禁类型': LICENSE_CLOUD_OPTIONS.find(option => option.value === payload.cloudAccesstype)?.label,
    '注册类型': payload.apply_type === 1 ? '特殊注册'
      : payload.resign_type === undefined || payload.resign_type === null || payload.resign_type === ''
        ? undefined : LICENSE_REG_TYPE_FALLBACK[Number(payload.resign_type)],
    '设备品牌': LICENSE_BRAND_OPTIONS.find(option => option.value === payload.equipment_brand)?.label,
    '其他设备品牌名': payload.equipment_brand_other,
    '授权时间': LICENSE_EXPIRY_OPTIONS.find(option => option.value === payload.expire_time)?.label,
    '有效天数': LICENSE_DAY_OPTIONS.find(option => option.value === payload.valid_days)?.label,
    'mac地址': payload.mac_addr,
    'MAC地址': payload.mac_addr,
    '项目序列号': payload.pro_serial,
    '项目编号': payload.pro_sno,
    '销售负责人': payload.seller_user,
    '服务单位': payload.service_company,
    '车场编码': payload.park_code,
    '合同编号': payload.contract_code,
    '合同客户名': payload.contract_customer,
    '合同项目名': payload.contract_pro_name ?? payload.erp_pro_name,
    '业务员': payload.salesperson_user_ids ?? payload.salesman_contact_ids ?? payload.contract_seller,
    '销售员': payload.contract_seller,
    '项目负责人': payload.pro_user,
    '项目合作模式': payload.project_cooperation_mode_name ?? licenseCoopModeLabel(payload.project_cooperation_mode),
    '车场运营商名称': payload.operator_name,
    '申请文件链接': payload.apply_file_url ?? payload.apply_file_link,
    '是否达到10个车场': payload.meets_ten_parks_name ?? payload.meets_ten_parks ?? payload.reached_ten_parks,
    '是否确认开通': payload.confirmed_open_name ?? payload.confirmed_open,
    '授权说明': payload.authorization_description,
    '申请功能': payload.check_func,
    '非艾支付渠道申请/进件入口申请原因': LICENSE_CHANNEL_APPLY_REASONS.find(option => option.value === payload.channel_apply_reason)?.label,
    '支付渠道调整申请原因': LICENSE_CHANNEL_ADJUST_REASONS.find(option => option.value === payload.channel_adjust_reason)?.label,
    '关联小程序类型': payload.programs_type,
    '日常跟进人员': payload.follow_up_user_ids,
    '备注': payload.remark,
  };
  const values: Record<string, unknown> = {};
  for (const field of fields) {
    const raw = business[field.name];
    if (raw === undefined || raw === null || raw === '') continue;
    if (field.type === 'radioV2' || field.type === 'checkboxV2') {
      const encode = (value: unknown) => field.options.find(option =>
        option.value === value || normalized(option.text) === normalized(value))?.value;
      if (field.type === 'checkboxV2' && Array.isArray(raw)) {
        const selected = raw.map(encode);
        if (selected.every(value => value !== undefined)) values[field.id] = selected;
      } else {
        const selected = encode(raw);
        if (selected !== undefined) values[field.id] = selected;
      }
    } else values[field.id] = raw;
  }
  return { ...values, ...record(payload.approval_fields) };
}

export const LICENSE_APPROVAL_EXISTING_FIELDS = new Set([
  '艾服务订单编号', '艾服务申请人', '艾服务单据创建时间日期', '开发环境',
  '项目名称', '软件类型', '销售负责人', '服务单位', '车场编码', '合同编号',
  '合同客户名', '合同项目名', '申请功能', '非艾支付渠道申请/进件入口申请原因',
  '支付渠道调整申请原因', '关联小程序类型', 'DateInterval', '备注', '申请文件',
  '申请类型', 'MPGS类型', '云门禁类型', '注册类型', '设备品牌', '其他设备品牌名',
  '授权时间', '有效天数', 'mac地址', 'MAC地址', '项目序列号', '项目编号', '销售员',
  '车场运营商名称', '项目合作模式',
]);

/** 9527 软件授权申请页不展示的审批流程字段。它们仍保留在审批定义和服务端映射中。 */
export const LICENSE_APPROVAL_HIDDEN_FIELDS = new Set([
  '项目负责人',
  '发货总金额',
  '合同累计收款金额',
  '累计合同收款金额',
  '合同总金额',
  '验收时间',
  '付款方式',
  '业务员',
  'ERP订单明细', '申请文件链接', '通道明细', 'MQTT设备明细', 'PLMP出库信息明细', 'plmp工单号',
]);

/** 与审批定义AND/OR及is/is_not保持一致，未知条件不猜测为已满足。 */
export function licenseApprovalFieldVisible(condition: unknown, values: Record<string, unknown>): boolean {
  if (condition === null || condition === undefined) return true;
  const group = record(condition);
  const checks: boolean[] = [];
  if (Array.isArray(group.conditions)) checks.push(...group.conditions.map(child => licenseApprovalFieldVisible(child, values)));
  if (Array.isArray(group.expressions)) {
    checks.push(...group.expressions.map(raw => {
      const expression = record(raw);
      const source = record(expression.source_widget);
      const actual = values[String(source.id ?? '')];
      const actuals = Array.isArray(actual) ? actual : [actual];
      const expected = Array.isArray(expression.standard_value) ? expression.standard_value : [expression.standard_value];
      const equal = actual !== undefined && actual !== null && actual !== '' &&
        expected.every(value => actuals.includes(value));
      if (expression.compare_type === 'is') return equal;
      if (expression.compare_type === 'is_not') return !equal;
      throw new Error('当前审批包含尚未支持的显示条件，请联系管理员核对');
    }));
  }
  if (!checks.length) throw new Error('当前审批字段的显示条件不完整，请联系管理员核对');
  if (group.conditional === 'AND') return checks.every(Boolean);
  if (group.conditional === 'OR') return checks.some(Boolean);
  throw new Error('当前审批字段的显示条件无法识别，请联系管理员核对');
}

/** 请求提交只增加当前定义的确定映射与真实补充值，不带入过期控件。 */
export function licenseApprovalSubmissionFields(fields: LicenseApprovalField[], payload: Record<string, unknown>) {
  const mapped = licenseApprovalMappedValues(fields, payload);
  const allowed = new Set(fields.map(field => field.id));
  const protectedNames = new Set(['艾服务订单编号', '艾服务申请人', '艾服务单据创建时间日期', '申请文件', '申请类型', '软件类型', '注册类型']);
  return Object.fromEntries(fields.filter(field => allowed.has(field.id) && !protectedNames.has(field.name))
    .filter(field => mapped[field.id] !== undefined)
    .map(field => [field.id, mapped[field.id]]));
}
