import { ConflictException } from '@nestjs/common';

export interface LicenseApprovalOption {
  value?: string;
  text?: string;
}

export interface LicenseApprovalWidget {
  id?: string;
  name?: string;
  type?: string;
  required?: boolean;
  visible?: boolean;
  option?: LicenseApprovalOption[];
  children?: LicenseApprovalWidget[];
}

export interface LicenseApprovalDefinition {
  approval_name?: string;
  status?: string;
  form?: string;
}

export type LicenseApprovalFieldValue =
  | string
  | number
  | boolean
  | null
  | LicenseApprovalFieldValue[]
  | { [key: string]: LicenseApprovalFieldValue };

export interface LicenseApprovalFormValue {
  id: string;
  type: string;
  value: LicenseApprovalFieldValue;
  open_ids?: string[];
  currency?: string;
}

export interface LicenseApprovalSubmissionContext {
  readonly fields?: Readonly<Record<string, unknown>>;
  readonly contacts?: Readonly<Record<string, unknown>>;
  readonly departments?: Readonly<Record<string, unknown>>;
  readonly attachments?: Readonly<Record<string, unknown>>;
  readonly tables?: Readonly<Record<string, unknown>>;
}

type SourceFields = Readonly<Record<string, readonly string[]>>;

const REGULAR_SOURCE_FIELDS: SourceFields = {
  "艾服务订单编号": ['license_code'],
  "艾服务申请人": ['apply_user_name'],
  "艾服务申请人所属部门/单位信息": ['applicant_unit_name'],
  "部门": ['applicant_department_id', 'department_id'],
  "经销商名称": ['dealer_name'],
  "艾服务申请人联系方式": ['apply_user_phone', 'applicant_contact'],
  "艾服务单据创建时间日期": ['created_at'],
  "项目名称": ['related_project_name', 'project_name'],
  "软件类型": ['software_type_name'],
  "申请功能": ['check_func'],
  "非艾支付渠道申请/进件入口申请原因": ['channel_apply_reason_name'],
  "支付渠道调整申请原因": ['channel_adjust_reason_name'],
  "关联小程序类型": ['programs_type'],
  "销售负责人": ['seller_user'],
  "服务单位": ['service_company'],
  "车场编码": ['park_code'],
  "合同编号": ['contract_code'],
  "合同客户名": ['contract_customer'],
  "合同项目名": ['contract_pro_name'],
  "业务员": ['contract_seller', 'seller_user'],
  "ERP单号": ['erp_number', 'order_no'],
  "物料名称": ['material_name'],
  "通道名称": ['channel_name'],
  "使用数量": ['use_count', 'quantity'],
  "MAC地址": ['channel_mac', 'mac_addr'],
  ERP订单明细: ['erp_order_rows'],
  "云车场通道明细": ['channel_rows'],
  DateInterval: ['time_range'],
  "日常跟进人员": ['follow_up_contact_ids'],
  "申请文件": ['approval_file_codes'],
  "合同总金额": ['contract_total_amount'],
  "发货总金额": ['delivery_total_amount'],
  "累计合同收款金额": ['contract_received_amount'],
  "验收时间": ['acceptance_date'],
  "付款方式": ['payment_method'],
  "备注": ['remark'],
  "项目负责人": ['pro_user'],
  "艾服务销售负责人审批意见": ['sales_approval_opinion'],
  "授权附件": ['authorization_file_codes'],
  "授权说明": ['authorization_description'],
};

const PLATFORM_SOURCE_FIELDS: SourceFields = {
  "艾服务订单编号": ['license_code'],
  "艾服务申请人": ['apply_user_name'],
  "艾服务申请人所属部门/单位信息": ['applicant_unit_name'],
  "艾服务申请人联系方式": ['apply_user_phone', 'applicant_contact'],
  "艾服务单据创建时间日期": ['created_at'],
  "开发环境": ['develop_environment'],
  "项目名称": ['related_project_name', 'project_name'],
  "软件类型": ['software_type_name'],
  "销售负责人": ['seller_user'],
  "车场编码": ['park_code'],
  "项目负责人": ['pro_user'],
  "艾服务销售负责人审批意见": ['sales_approval_opinion'],
  "合同编号": ['contract_code'],
  "车场运营商名称": ['operator_name'],
  "项目合作模式": ['project_cooperation_mode_name'],
  "备注": ['remark'],
  "申请文件链接": ['apply_file_link'],
  "是否达到10个车场": ['meets_ten_parks_name'],
  "业务员": ['salesman_contact_ids'],
  "是否确认开通": ['confirmed_open_name'],
  "授权说明": ['authorization_description'],
};

const CONTACT_FIELDS = new Set(['日常跟进人员', '业务员']);

export function parseApprovalForm(form: string | undefined): LicenseApprovalWidget[] {
  if (!form?.trim()) throw new ConflictException('审批定义未返回表单控件');
  let parsed: unknown;
  try {
    parsed = JSON.parse(form);
  } catch {
    throw new ConflictException('审批定义表单控件格式不正确');
  }
  if (!Array.isArray(parsed)) throw new ConflictException('审批定义表单控件格式不正确');
  return parsed.filter((item): item is LicenseApprovalWidget =>
    Boolean(item && typeof item === 'object' && typeof (item as LicenseApprovalWidget).id === 'string'),
  );
}

export function missingRequiredLicenseWidgets(
  widgets: LicenseApprovalWidget[],
  mappedIds?: ReadonlySet<string>,
): string[] {
  return widgets
    .filter(widget => widget.required && widget.visible !== false && (
      mappedIds ? !mappedIds.has(String(widget.id)) : unsupportedRequired(widget)
    ))
    .map(widget => String(widget.name ?? widget.id));
}

export function buildLicenseApprovalForm(
  widgets: LicenseApprovalWidget[],
  baseline: Readonly<Record<string, unknown>>,
  context: LicenseApprovalSubmissionContext = {},
): LicenseApprovalFormValue[] {
  const form = widgets.flatMap(widget => mapWidget(widget, baseline, context));
  const missing = missingRequiredLicenseWidgets(
    widgets,
    new Set(form.map(value => value.id)),
  );
  if (missing.length) {
    throw new ConflictException(
      `以下必填审批字段缺少真实来源，已阻止创建审批实例：${missing.join('、')}`,
    );
  }
  return form;
}

function unsupportedRequired(widget: LicenseApprovalWidget): boolean {
  return !mapWidget(widget, {}, {}).some(value => value.id === widget.id);
}

function mapWidget(
  widget: LicenseApprovalWidget,
  baseline: Readonly<Record<string, unknown>>,
  context: LicenseApprovalSubmissionContext,
): LicenseApprovalFormValue[] {
  if (!widget.id || !widget.name || widget.visible === false) return [];
  const rawValue = sourceValue(widget.name, widget, baseline, context);
  const type = String(widget.type ?? '');
  if (rawValue === undefined || rawValue === null || `${rawValue}`.trim() === '') return [];
  if (isUnsupportedType(type)) return [];

  switch (type) {
    case 'input':
    case 'textarea':
      return [{ id: widget.id, type, value: `${rawValue}` }];
    case 'date':
      return [{ id: widget.id, type, value: rfc3339(rawValue) }];
    case 'dateInterval':
      return [{ id: widget.id, type, value: dateInterval(rawValue) }];
    case 'radio':
    case 'radioV2':
      return [{ id: widget.id, type, value: optionValue(widget, rawValue, false) }];
    case 'checkbox':
    case 'checkboxV2':
      return [{ id: widget.id, type, value: optionValue(widget, rawValue, true) as string[] }];
    case 'contact': {
      const ids = contactIds(rawValue);
      return ids.length ? [{ id: widget.id, type, value: ids }] : [];
    }
    case 'department': {
      const ids = departmentIds(rawValue);
      return ids.length
        ? [{ id: widget.id, type, value: ids.map(id => ({ open_id: id })) }]
        : [];
    }
    case 'attachmentV2':
    case 'image':
    case 'imageV2': {
      const codes = stringList(rawValue);
      return codes.length ? [{ id: widget.id, type, value: codes }] : [];
    }
    case 'fieldList': {
      const rows = licenseFieldListRows(rawValue, widget);
      return rows.length ? [{ id: widget.id, type, value: rows }] : [];
    }
    case 'amount': {
      const amount = amountValue(rawValue);
      return amount === undefined
        ? []
        : [{ id: widget.id, type, value: amount.value, currency: amount.currency }];
    }
    default:
      return [];
  }
}

function isUnsupportedType(type: string): boolean {
  return type === 'serialNumber' || type === 'address' || type === 'text' ||
    type === 'mutableGroup' || type === 'account' || type.endsWith('Group');
}

function sourceValue(
  widgetName: string,
  widget: LicenseApprovalWidget,
  baseline: Readonly<Record<string, unknown>>,
  context: LicenseApprovalSubmissionContext,
): unknown {
  const direct = context.fields?.[widgetName];
  if (direct !== undefined) return direct;
  const keys = widget.type === 'contact' && PLATFORM_SOURCE_FIELDS[widgetName]
    ? PLATFORM_SOURCE_FIELDS[widgetName]
    : REGULAR_SOURCE_FIELDS[widgetName] ?? PLATFORM_SOURCE_FIELDS[widgetName] ?? [];
  for (const key of keys) {
    const value = context.fields?.[key] ?? baseline[key];
    if (value !== undefined && value !== null) return value;
  }
  if (CONTACT_FIELDS.has(widgetName)) return context.contacts?.[widgetName];
  if (widget.type === 'department') return context.departments?.[widgetName];
  if (widget.type === 'attachmentV2' || widget.type === 'image' || widget.type === 'imageV2')
    return context.attachments?.[widgetName];
  if (widget.type === 'fieldList') return context.tables?.[widgetName];
  return undefined;
}

function optionValue(
  widget: LicenseApprovalWidget,
  rawValue: unknown,
  multiple: boolean,
): string | string[] {
  const inputs = multiple && Array.isArray(rawValue) ? rawValue : [rawValue];
  const selected = inputs.map(value => resolveOption(widget.option ?? [], value));
  const invalid = selected.filter(value => !value);
  if (invalid.length) {
    throw new ConflictException(
      `审批控件「${widget.name}」的业务值不在生产定义选项中：${invalid.join('、')}`,
    );
  }
  return multiple ? selected as string[] : selected[0] as string;
}

function resolveOption(options: LicenseApprovalOption[], value: unknown): string | undefined {
  const wanted = optionLabel(value);
  return options.find(option => optionLabel(option.text) === wanted)?.value;
}

function optionLabel(value: unknown): string {
  return `${value ?? ''}`.replace(/\s+/g, '');
}

function contactIds(value: unknown): string[] {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    return stringList(record.value ?? record.user_ids ?? record.ids);
  }
  return stringList(value);
}

function departmentIds(value: unknown): string[] {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    return stringList(record.open_ids ?? record.ids ?? record.value);
  }
  return stringList(value);
}

export function licenseFieldListRows(value: unknown, widget?: LicenseApprovalWidget): LicenseApprovalFieldValue[][] {
  if (!Array.isArray(value)) throw new ConflictException(`审批明细「${widget?.name ?? ''}」的值必须是行数组`);
  if (!value.length) return [];
  const children = widget?.children ?? [];
  return value.map((row, rowIndex) => {
    if (Array.isArray(row)) return row as LicenseApprovalFieldValue[];
    if (!row || typeof row !== 'object') {
      throw new ConflictException(`审批明细「${widget?.name ?? ''}」第${rowIndex + 1}行格式不正确`);
    }
    if (!children.length) {
      throw new ConflictException(`审批明细「${widget?.name ?? ''}」缺少生产定义子控件，无法格式化`);
    }
    return children.map(child => childValue(child, row as Record<string, unknown>));
  });
}

function childValue(widget: LicenseApprovalWidget, row: Record<string, unknown>): LicenseApprovalFieldValue {
  const value = sourceValue(String(widget.name ?? ''), widget, row, {});
  if (value === undefined || value === null || `${value}`.trim() === '') {
    throw new ConflictException(`审批明细「${widget.name ?? ''}」缺少真实值`);
  }
  const type = String(widget.type ?? '');
  if (type === 'date') return rfc3339(value);
  if (type === 'amount') {
    const amount = amountValue(value);
    if (amount === undefined) throw new ConflictException(`审批明细「${widget.name ?? ''}」金额无效`);
    return amount.value;
  }
  if (type === 'radio' || type === 'radioV2') return optionValue(widget, value, false);
  if (type === 'checkbox' || type === 'checkboxV2') return optionValue(widget, value, true);
  if (type === 'contact' || type === 'department') {
    const ids = type === 'contact' ? contactIds(value) : departmentIds(value);
    if (!ids.length) throw new ConflictException(`审批明细「${widget.name ?? ''}」缺少真实账号`);
    return type === 'contact' ? ids : ids.map(id => ({ open_id: id }));
  }
  if (type === 'attachmentV2' || type === 'image' || type === 'imageV2') {
    const codes = stringList(value);
    if (!codes.length) throw new ConflictException(`审批明细「${widget.name ?? ''}」缺少真实附件编码`);
    return codes;
  }
  return `${value}`;
}

function amountValue(value: unknown): { value: number; currency: string } | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    const amount = Number(record.value);
    if (!Number.isFinite(amount)) return undefined;
    return { value: amount, currency: String(record.currency ?? 'CNY') };
  }
  const amount = Number(value);
  return Number.isFinite(amount) ? { value: amount, currency: 'CNY' } : undefined;
}

function rfc3339(value: unknown): string {
  const text = `${value}`.trim();
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) throw new ConflictException(`日期值格式无效：${text}`);
  return parsed.toISOString();
}

function dateInterval(value: unknown): { start: string; end: string; interval: number } {
  const range = Array.isArray(value)
    ? value
    : value && typeof value === 'object'
      ? [(value as Record<string, unknown>).start, (value as Record<string, unknown>).end]
      : [];
  if (range.length !== 2) throw new ConflictException('日期区间必须包含开始和结束时间');
  const start = new Date(`${range[0]}`);
  const end = new Date(`${range[1]}`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end.getTime() < start.getTime())
    throw new ConflictException('日期区间无效或结束早于开始');
  const days = Math.max(1, (end.getTime() - start.getTime()) / 86400000);
  return { start: start.toISOString(), end: end.toISOString(), interval: days };
}

function stringList(value: unknown): string[] {
  if (typeof value === 'string') return value.trim() ? [value.trim()] : [];
  if (typeof value === 'number' || typeof value === 'boolean') return [`${value}`];
  if (!Array.isArray(value)) return [];
  return value.flatMap(item => {
    if (typeof item === 'string') return item.trim() ? [item.trim()] : [];
    if (typeof item === 'number' || typeof item === 'boolean') return [`${item}`];
    if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      const id = String(record.id ?? record.user_id ?? record.open_id ?? '').trim();
      return id ? [id] : [];
    }
    return [];
  });
}
