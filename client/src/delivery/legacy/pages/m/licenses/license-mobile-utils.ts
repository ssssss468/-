import type { LicenseItem } from '@shared/delivery-source/license.interface';
import {
  LICENSE_BRAND_OPTIONS, LICENSE_CHANNEL_APPLY_REASONS, LICENSE_CHANNEL_ADJUST_REASONS, LICENSE_SOFTWARE_TYPE_KNOWN,
  LICENSE_CLOUD_OPTIONS,
  LICENSE_DAY_OPTIONS,
  LICENSE_EXPIRY_OPTIONS,
  LICENSE_MPGS_OPTIONS,
  licenseCoopModeLabel,
} from '@shared/delivery-source/license.interface';
import { getErrorMessage } from '../../../utils/api-error';

export const LICENSE_MOBILE_PATH = '/delivery/m/license';
export const LICENSE_MOBILE_PAGE_SIZE = 20;

export interface LicenseDetailRow {
  label: string;
  value: string;
}

export function readLicenseMobileError(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return getErrorMessage(error, fallback);
}

export function hasSavedValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== '' &&
    (!Array.isArray(value) || value.length > 0);
}

export function savedText(value: unknown): string {
  if (!hasSavedValue(value)) return '—';
  if (Array.isArray(value)) return value.map(savedText).join('、');
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    const label = record.name ?? record.label ?? record.zh_cn ?? record.en_us ?? record.text;
    return label !== undefined ? savedText(label) : JSON.stringify(value);
  }
  return String(value);
}

export function savedDate(value: unknown): string {
  if (typeof value !== 'string' || /^\d{4}-\d{2}-\d{2}$/.test(value)) return savedText(value);
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return savedText(value);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  return ['year', 'month', 'day'].map(name => parts.find(part => part.type === name)?.value).join('-');
}

export function savedDateTime(value: unknown): string {
  if (typeof value !== 'string') return savedText(value);
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).format(date)
    : savedText(value);
}

export function licenseStatusTone(status: number | undefined): string {
  if (status === 3) return 'bg-emerald-100 text-emerald-700';
  if (status === 1) return 'bg-blue-100 text-blue-700';
  if (status === 5) return 'bg-red-100 text-red-700';
  if (status === 4) return 'bg-violet-100 text-violet-700';
  if (status === 6) return 'bg-slate-200 text-slate-600';
  return 'bg-amber-100 text-amber-800';
}

export function licenseMobileEditValues(detail: Record<string, unknown>): Record<string, unknown> {
  return {
    ...detail,
    apply_type: detail.apply_type_code,
    software_type: detail.software_type_code,
  };
}

function optionLabel(
  options: Array<{ label: string; value: string | number }>,
  value: unknown,
): unknown {
  if (!hasSavedValue(value)) return value;
  return options.find(option => String(option.value) === String(value))?.label ?? value;
}

function pick(detail: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    if (hasSavedValue(detail[key])) return detail[key];
  }
  return undefined;
}

export function licenseDetailRows(detail: Record<string, unknown>): LicenseDetailRow[] {
  const rows: Array<[string, unknown]> = [
    ['子系统名称', pick(detail, 'project_name', 'pro_name')],
    ['关联项目', detail.related_project_name],
    ['申请类型', detail.apply_type],
    ['注册类型', detail.reg_type],
    ['软件类型', LICENSE_SOFTWARE_TYPE_KNOWN.find(x => x.id === (detail.software_type_code ?? detail.software_type))?.name],
    ['销售负责人', detail.seller_user],
    ['服务单位', pick(detail, 'service_company', 'pro_service_company')],
    ['申请码', detail.applyCode], ['申请表链接', detail.applyOnlineUrl],
    ['非艾支付渠道申请/进件入口申请原因', optionLabel(LICENSE_CHANNEL_APPLY_REASONS, detail.channel_apply_reason)],
    ['支付渠道调整申请原因', optionLabel(LICENSE_CHANNEL_ADJUST_REASONS, detail.channel_adjust_reason)],
    ['客户使用私人账号', detail.customer_private_flag], ['关联小程序类型', detail.programs_type],
    ['合同编号', pick(detail, 'contract_no', 'contract_code')],
    ['ERP项目名', pick(detail, 'erp_pro_name', 'contract_pro_name')],
    ['合同客户', detail.contract_customer],
    ['申请功能', detail.check_func],
    ['其他申请功能', detail.other_func_name],
    ['申请人部门', detail.applicant_department_name],
    ['申请人联系方式', detail.applicant_phone],
    ['项目编号', detail.pro_sno],
    ['项目序列号', detail.pro_serial],
    ['开发环境', detail.develop_environment],
    ['项目合作模式', licenseCoopModeLabel(detail.project_cooperation_mode) ?? detail.project_cooperation_mode],
    ['车场运营商名称', detail.operator_name],
    ['项目负责人', detail.pro_user],
    ['设备品牌', optionLabel(LICENSE_BRAND_OPTIONS, detail.equipment_brand)],
    ['设备其他品牌', detail.equipment_brand_other],
    ['MPGS类型', optionLabel(LICENSE_MPGS_OPTIONS, detail.mpgsType)],
    ['云门禁类型', optionLabel(LICENSE_CLOUD_OPTIONS, detail.cloudAccesstype)],
    ['MAC地址', pick(detail, 'mac', 'mac_addr')],
    ['授权时间', optionLabel(LICENSE_EXPIRY_OPTIONS, detail.expire_time)],
    ['有效天数', optionLabel(LICENSE_DAY_OPTIONS, detail.valid_days)],
    ['备注', detail.remark],
  ];
  const range = Array.isArray(detail.time_range)
    ? detail.time_range
    : detail.time_from || detail.time_to ? [detail.time_from, detail.time_to] : null;
  if (range) rows.splice(rows.length - 1, 0, ['起始时间', range.map(savedDate).join(' 至 ')]);
  return rows
    .filter(([, value]) => hasSavedValue(value))
    .map(([label, value]) => ({ label, value: savedText(value) }));
}

export function isApplicantRow(row: LicenseItem): boolean {
  return row.is_applicant === true;
}
