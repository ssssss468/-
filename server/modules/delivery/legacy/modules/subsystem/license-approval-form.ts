import { needsCloudChannels } from '@shared/delivery-source/license-validation';
import { licenseCoopModeLabel } from '@shared/delivery-source/license.interface';

/** Values are mapped against the live definition. No widget IDs or option indexes are assumed. */
export interface ApprovalWidget {
  id: string;
  name: string;
  type: string;
  required?: boolean;
  visible?: boolean;
  option?: unknown;
  display_condition?: unknown;
  children?: ApprovalWidget[];
  applicantWritable?: boolean;
}

export interface ApprovalIdentity {
  applyUserName: string;
  createdAt?: Date;
  licenseCode?: string;
  softwareTypeName?: string;
  applyTypeName?: string;
}

export interface ApprovalFormItem {
  id: string;
  type: string;
  value: unknown;
  currency?: string;
}

const PROCESS_FIELDS = new Set(['流水号', '授权说明', '授权附件', '授权激活码', '艾服务销售负责人审批意见', '是否确认开通']);
/** 申请页面已移除的审批控件：审批定义仍标必填时不再因空值拦截提交。 */
const REMOVED_FORM_FIELDS = new Set(['ERP订单明细']);
const blank = (value: unknown): boolean => value === undefined || value === null || value === '' ||
  (Array.isArray(value) && value.length === 0);
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const normalized = (value: unknown) => String(value ?? '').replace(/\s/g, '').replaceAll('（', '(').replaceAll('）', ')');

export function parseApprovalWidgets(form: unknown): ApprovalWidget[] {
  let parsed: unknown;
  try { parsed = typeof form === 'string' ? JSON.parse(form) : form; }
  catch { throw new Error('飞书审批定义的表单格式无效'); }
  if (!Array.isArray(parsed) || !parsed.length) throw new Error('飞书审批定义缺少表单控件');
  const visit = (widgets: unknown[]): ApprovalWidget[] => widgets.map(value => {
    const widget = record(value);
    if (!widget.id || !widget.type || !widget.name) throw new Error('飞书审批控件缺少ID、名称或类型');
    return {
      ...widget,
      id: String(widget.id), name: String(widget.name), type: String(widget.type),
      children: Array.isArray(widget.children) ? visit(widget.children) : undefined,
    } as ApprovalWidget;
  });
  return visit(parsed);
}

export function approvalFieldDescriptors(widgets: ApprovalWidget[]): Array<Record<string, unknown>> {
  return widgets.filter(widget => !PROCESS_FIELDS.has(widget.name) && widget.visible !== false && widget.applicantWritable !== false).map(widget => ({
    id: widget.id, name: widget.name, type: widget.type, required: Boolean(widget.required),
    visible: widget.visible !== false,
    options: Array.isArray(widget.option) ? widget.option : [],
    displayCondition: widget.display_condition ?? null,
    children: widget.children ? approvalFieldDescriptors(widget.children) : undefined,
  }));
}

function optionValue(widget: ApprovalWidget, value: unknown): string {
  const options = Array.isArray(widget.option) ? widget.option.map(record) : [];
  const matches = options.filter(option => option.value === value || normalized(option.text) === normalized(value));
  if (matches.length !== 1) throw new Error(`「${widget.name}」的选项与当前审批定义不一致，请重新选择`);
  return String(matches[0].value);
}

function conditionMatches(condition: unknown, values: Map<string, unknown>): boolean {
  if (condition === undefined || condition === null) return true;
  const group = record(condition);
  const checks: boolean[] = [];
  if (Array.isArray(group.conditions)) {
    checks.push(...group.conditions.map(child => conditionMatches(child, values)));
  }
  if (Array.isArray(group.expressions)) {
    for (const raw of group.expressions) {
      const expression = record(raw);
      const source = record(expression.source_widget);
      const actual = values.get(String(source.id ?? ''));
      const expected = expression.standard_value;
      const actuals = Array.isArray(actual) ? actual : [actual];
      const expectedValues = Array.isArray(expected) ? expected : [expected];
      const equal = !blank(actual) && expectedValues.every(item => actuals.includes(item));
      if (expression.compare_type === 'is') checks.push(equal);
      else if (expression.compare_type === 'is_not') checks.push(!equal);
      else throw new Error('审批定义包含尚未支持的显示条件，请管理员核对表单定义');
    }
  }
  if (!checks.length) throw new Error('审批控件显示条件为空，无法确认必填范围');
  if (group.conditional === 'AND') return checks.every(Boolean);
  if (group.conditional === 'OR') return checks.some(Boolean);
  throw new Error('审批控件显示条件逻辑无法识别');
}

/** Existing values retain their business meanings. Extra fields use the current widget IDs. */
function mappedValues(payload: Record<string, unknown>, identity: ApprovalIdentity): Record<string, unknown> {
  const choiceLabel = (value: unknown, choices: Record<number, string>) =>
    value === undefined || value === null || value === '' ? undefined : choices[Number(value)];
  const extensionRows = Array.isArray(payload.extension_projects) ? payload.extension_projects : [];
  const mainProjectName = payload.related_project_name ?? payload.pro_name;
  const projectInfoRows = extensionRows.length ? extensionRows
    : blank(mainProjectName) && blank(payload.park_code) ? []
      : [{ pro_name: mainProjectName, park_code: payload.park_code }];
  return {
    '艾服务订单编号': identity.licenseCode,
    '艾服务申请人': identity.applyUserName,
    '艾服务单据创建时间日期': identity.createdAt?.toISOString(),
    '艾服务申请人所属部门/单位信息': payload.applicant_organization ?? payload.applicant_unit_name ?? '内部人员',
    '部门': payload.applicant_department_ids ?? payload.applicant_department_id,
    '经销商名称': payload.applicant_dealer_name ?? payload.dealer_name,
    '艾服务申请人联系方式': payload.applicant_phone ?? payload.apply_user_phone ?? payload.applicant_contact,
    '申请类型': identity.applyTypeName ?? choiceLabel(payload.apply_type, { 0: '常规软件授权', 1: '特批授权', 2: '平台功能申请', 3: '开放平台接口申请' }),
    '开发环境': payload.develop_environment,
    '项目名称': payload.related_project_name ?? payload.pro_name,
    '软件类型': identity.softwareTypeName ?? payload.software_type_name,
    'MPGS类型': payload.mpgs_type_name ?? choiceLabel(payload.mpgsType, {
      1: 'MPGS（基础、3D寻车）', 2: 'MPGS-V2(高位枪版)', 3: 'MPGS-V3(室外版)',
    }),
    '云门禁类型': payload.cloud_access_type_name ?? choiceLabel(payload.cloudAccesstype, {
      1: '云门禁B-ACMS_C（＜2000人、＜10台）',
      2: '云门禁B-ACMS_C/IMD（付费，4000人，30台）',
      3: '云门禁B-ACMS_C/AVC（付费，6000人，50台）',
      4: '云门禁B-ACMS_C/PRO（付费，人数、设备不限）',
    }),
    '注册类型': payload.resign_type_name ?? (Number(payload.apply_type) === 1 ? '特殊注册' :
      choiceLabel(payload.resign_type, { 0: '首次注册', 1: '延期', 2: '变更', 3: '特殊注册' })),
    '设备品牌': payload.equipment_brand_name ?? choiceLabel(payload.equipment_brand, { 1: '艾科', 2: '中性', 3: '其他' }),
    '其他设备品牌名': payload.equipment_brand_other,
    '授权时间': choiceLabel(payload.expire_time, { [-1]: '永久', 0: '限时' }),
    '有效天数': choiceLabel(payload.valid_days, { 7: '7天', 15: '15天', 30: '30天', 60: '大于30天' }),
    'mac地址': payload.mac_addr,
    '项目编号': payload.pro_sno,
    '项目序列号': payload.pro_serial,
    '销售员': payload.contract_seller ?? payload.seller_user,
    '项目信息及车场编码': projectInfoRows,
    '通道明细': Number(payload.software_type) === 11 && Array.isArray(payload.channel_result)
      ? payload.channel_result.filter(row => row.channel_mac) : payload.channel_result,
    'MQTT设备明细': payload.mqtt_device_rows,
    'PLMP出库信息明细': payload.plmp_outbound_rows,
    'plmp工单号': payload.plmp_work_order,
    '销售负责人': payload.seller_user,
    '服务单位': payload.service_company,
    '车场编码': payload.park_code,
    '合同编号': payload.contract_code,
    '合同客户名': payload.contract_customer,
    '合同项目名': payload.erp_pro_name ?? payload.contract_pro_name,
    '业务员': payload.salesperson_user_ids ?? payload.salesman_contact_ids ?? payload.contract_seller,
    '项目负责人': payload.pro_user,
    '车场运营商名称': payload.operator_name,
    '项目合作模式': payload.project_cooperation_mode_name ?? licenseCoopModeLabel(payload.project_cooperation_mode),
    '申请功能': payload.check_func,
    '非艾支付渠道申请/进件入口申请原因': payload.channel_apply_reason_text,
    '支付渠道调整申请原因': payload.channel_adjust_reason_text,
    '关联小程序类型': payload.programs_type,
    '日常跟进人员': payload.follow_up_user_ids ?? payload.follow_up_contact_ids,
    '合同总金额': payload.contract_total_amount,
    '发货总金额': payload.delivery_total_amount,
    '合同累计收款金额': payload.contract_received_amount,
    '累计合同收款金额': payload.contract_received_amount,
    '付款方式': payload.payment_method,
    '验收时间': payload.acceptance_date,
    'DateInterval': Array.isArray(payload.time_range) ? {
      start: payload.time_range[0], end: payload.time_range[1],
    } : undefined,
    '备注': Array.isArray(payload.check_func) && payload.check_func.some(name => ['非艾支付支付服务', '【付费】支付服务'].includes(name))
      ? [payload.remark, '客户使用私人账号：' + payload.customer_private_flag].filter(Boolean).join('\n') : payload.remark,
    '申请文件链接': payload.apply_file_url ?? payload.apply_file_link,
    '是否达到10个车场': payload.meets_ten_parks_name ?? payload.meets_ten_parks ?? payload.reached_ten_parks,
    '是否确认开通': payload.confirmed_open_name ?? payload.confirmed_open,
    // Only approval-upload file codes can be used by attachmentV2.
    '申请文件': payload.approval_file_codes,
    'ERP订单明细': payload.approval_erp_rows ?? payload.erp_order_rows ?? payload.erp_order_list,
    '云车场通道明细': payload.approval_channel_rows ?? payload.channel_rows,
  };
}

const ROW_SOURCES: Record<string, string[]> = {
  '项目名称': ['pro_name', 'project_name'], '车场编码': ['park_code'],
  'ERP单号': ['erp_number', 'order_no'], '物料名称': ['material_name'],
  '通道名称': ['channel_name'], '通道名': ['channel_name'], 'mac地址': ['channel_mac', 'mac_addr'],
  '使用数量': ['use_count', 'quantity'], '通道ID': ['channel_id'], '通道编码': ['channel_code'],
  '设备编码': ['device_code'], '设备名称': ['device_name'],
  '设备唯一码': ['device_unique_code', 'device_serial'], '产品物料编码': ['material_code'],
};

function encodeValue(widget: ApprovalWidget, value: unknown): unknown {
  switch (widget.type) {
    case 'input':
    case 'textarea':
      if (typeof value !== 'string' && typeof value !== 'number') throw new Error(`「${widget.name}」需要文本`);
      return String(value).trim();
    case 'radioV2':
      return optionValue(widget, value);
    case 'checkboxV2':
      if (!Array.isArray(value)) throw new Error(`「${widget.name}」需要多选值`);
      return [...new Set(value.map(item => optionValue(widget, item)))];
    case 'contact':
    case 'department':
    case 'attachmentV2':
      if (!Array.isArray(value) || value.some(item => typeof item !== 'string' || !item.trim())) {
        throw new Error(`「${widget.name}」需要真实${widget.type === 'contact' ? '飞书用户' : widget.type === 'department' ? '部门' : '审批附件'}标识列表`);
      }
      if (record(widget.option).multi === false && value.length > 1) throw new Error(`「${widget.name}」只能选择一项`);
      return widget.type === 'department' ? value.map(open_id => ({ open_id })) : value;
    case 'date': {
      const date = new Date(String(value));
      if (!Number.isFinite(date.getTime())) throw new Error(`「${widget.name}」日期无效`);
      return date.toISOString();
    }
    case 'dateInterval': {
      const interval = record(value);
      const start = new Date(String(interval.start ?? ''));
      const end = new Date(String(interval.end ?? ''));
      if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end < start) {
        throw new Error(`「${widget.name}」起止日期无效`);
      }
      return { start: start.toISOString(), end: end.toISOString(), interval: Math.max(1, (end.getTime() - start.getTime()) / 86400000) };
    }
    case 'amount': {
      const amount = typeof value === 'object' ? record(value).value : value;
      if (blank(amount) || !Number.isFinite(Number(amount))) throw new Error(`「${widget.name}」金额无效`);
      return Number(amount);
    }
    case 'fieldList':
      if (!Array.isArray(value)) throw new Error(`「${widget.name}」需要明细行`);
      return value.map(row => {
        const source = record(row);
        const fields: Record<string, unknown> = {};
        for (const child of widget.children ?? []) {
          const alias = ROW_SOURCES[child.name]?.find(key => source[key] !== undefined);
          fields[child.id] = source[child.id] ?? source[child.name] ?? (alias ? source[alias] : undefined);
        }
        const built = buildWidgets(widget.children ?? [], fields);
        if (built.missing.length || built.errors.length || !built.items.length) {
          throw new Error(`「${widget.name}」明细内容不完整${built.errors.length ? `（${built.errors.join('、')}）` : ''}`);
        }
        return built.items;
      });
    default:
      throw new Error(`「${widget.name}」的${widget.type}控件暂不支持，请管理员核对`);
  }
}

function buildWidgets(widgets: ApprovalWidget[], raw: Record<string, unknown>) {
  const values = new Map<string, unknown>();
  const encodingErrors = new Map<string, string>();
  const items: ApprovalFormItem[] = [], missing: string[] = [], errors: string[] = [];
  for (const widget of widgets) {
    if (PROCESS_FIELDS.has(widget.name) || widget.visible === false || widget.applicantWritable === false || blank(raw[widget.id])) continue;
    try { values.set(widget.id, encodeValue(widget, raw[widget.id])); }
    catch (error) { encodingErrors.set(widget.id, (error as Error).message); }
  }
  for (const widget of widgets) {
    if (PROCESS_FIELDS.has(widget.name) || widget.visible === false || widget.applicantWritable === false) continue;
    try {
      if (!conditionMatches(widget.display_condition, values)) continue;
      if (encodingErrors.has(widget.id)) { errors.push(encodingErrors.get(widget.id)!); continue; }
      const value = values.get(widget.id);
      if (blank(value)) {
        if (widget.required && !REMOVED_FORM_FIELDS.has(widget.name)) missing.push(widget.name);
      } else items.push({
        id: widget.id, type: widget.type, value,
        ...(widget.type === 'amount' ? { currency: String(record(raw[widget.id]).currency ?? 'CNY') } : {}),
      });
    } catch (error) { errors.push((error as Error).message); }
  }
  return { items, missing, errors };
}

export function buildLicenseApprovalForm(
  widgets: ApprovalWidget[], payload: Record<string, unknown>, identity: ApprovalIdentity,
) {
  const mapped = mappedValues(payload, identity);
  const extras = record(payload.approval_fields);
  const known = new Set(widgets.map(widget => widget.id));
  const errors = Object.keys(extras).filter(id => !known.has(id)).map(() => '审批表单控件已变更，请刷新后重新填写');
  const raw: Record<string, unknown> = {};
  for (const widget of widgets) {
    if (PROCESS_FIELDS.has(widget.name) || widget.applicantWritable === false) {
      if (!blank(extras[widget.id])) errors.push(`「${widget.name}」由审批或授权办理人填写`);
      continue;
    }
    if (['云车场通道明细', '项目信息及车场编码'].includes(widget.name) && !blank(extras[widget.id])) {
      errors.push(`「${widget.name}」必须通过正式来源选择，不能手填审批明细`);
    }
    // Established application fields retain the saved request's canonical values.
    const protectedIdentity = [
      '艾服务申请人', '艾服务订单编号', '艾服务单据创建时间日期', '申请文件',
      '申请类型', '软件类型', '注册类型', '项目名称', '车场编码',
      '服务单位', '合同编号', '合同客户名', '合同项目名', '销售负责人',
      '设备品牌', '其他设备品牌名', 'mac地址', 'MPGS类型', '云门禁类型',
      '授权时间', '有效天数', '项目编号', '项目序列号', '申请功能',
      '云车场通道明细', '项目信息及车场编码', '通道明细', 'ERP订单明细', '申请文件链接', '备注', '开发环境', 'DateInterval',
      '艾服务申请人联系方式', '艾服务申请人所属部门/单位信息', '部门', '销售员', '业务员',
    ].includes(widget.name);
    raw[widget.id] = protectedIdentity ? mapped[widget.name] : extras[widget.id] ?? mapped[widget.name];
  }
  // 按创建页的适用范围处理旧模板中的额外标星项，保留已填写的真实值。
  const software = Number(payload.software_type);
  const optional = new Set<string>();
  if ([0, 1].includes(Number(payload.apply_type))) {
    if ([10, 12, 16].includes(software)) optional.add('mac地址');
    if (software === 11) optional.add('通道明细');
    if ([2, 11].includes(software)) {
      optional.add('MQTT设备明细');
      optional.add('PLMP出库信息明细');
    }
  }
  if (Number(payload.apply_type) === 2 && !needsCloudChannels(software, payload.park_code,
    Array.isArray(payload.check_func) ? payload.check_func : [])) optional.add('云车场通道明细');
  const built = buildWidgets(widgets.map(widget => optional.has(widget.name) ? { ...widget, required: false } : widget), raw);
  return { ...built, errors: [...errors, ...built.errors], fields: approvalFieldDescriptors(widgets) };
}
