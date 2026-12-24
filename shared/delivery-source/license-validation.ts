import { LICENSE_SOFTWARE_TYPE_KNOWN, LICENSE_DEV_ENV_OPTIONS, LICENSE_DAY_OPTIONS, LICENSE_FUNC_EXCLUSIVE, licenseVisibility } from './license.interface';
import { licenseAttachmentsError } from './license-attachments';

const normalized = (name: string) => name.replace(/[（]/g, '(').replace(/[）]/g, ')').replace('上线—点停', '上线一点停').replace(/\s/g, '');
const erpFunctions = new Set(['智泊巡检', '电子发票服务(功能)', '移动云对讲功能',
  ...['30天', '90天', '180天', '1年'].map(days => '事件视频稽核服务(' + days + ')'),
  '视频监控平台服务接入(7天)', '远程值守(专业版)'].map(name => '【付费】' + name));
const exclusive = new Set([...LICENSE_FUNC_EXCLUSIVE, ...erpFunctions, '非艾支付渠道申请',
  '非艾支付进件入口申请', '支付渠道调整申请'].map(normalized));
export const exclusiveFunction = (name: string) => exclusive.has(normalized(name));
export const licenseErpAvailable = (software: number, functions: string[]) =>
  software === 7 && functions.some(name => erpFunctions.has(normalized(name)));
export const needsCloudChannels = (software: number, park: unknown, functions: string[]) =>
  [0, 3, 7].includes(software) && Boolean(String(park ?? '').trim()) &&
  functions.some(name => LICENSE_FUNC_EXCLUSIVE.some(f => f.includes('云托管服务') && normalized(name) === normalized(f)));
export function validApplicationLink(value: unknown) {
  try {
    const url = new URL(String(value));
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}
export function licenseSubmissionError(values: Record<string, unknown>): string | null {
  const text = (key: string) => values[key] === undefined || values[key] === null ? '' : String(values[key]).trim();
  const number = (key: string) => text(key) === '' ? undefined : Number(values[key]);
  const apply = number('apply_type');
  if (apply === undefined || !Number.isInteger(apply) || apply < 0 || apply > 3) return '请选择申请类型';
  if (apply === 3 && !LICENSE_DEV_ENV_OPTIONS.some(item => item.value === text('develop_environment'))) return '请选择开发环境';
  const devEnvTest = apply === 3 && text('develop_environment') === '测试环境';
  const software = number('software_type');
  const attachmentError = licenseAttachmentsError(values.file_list);
  if (attachmentError) return attachmentError;
  const visibility = licenseVisibility(apply, software, number('expire_time'), number('equipment_brand'), devEnvTest);
  if (!LICENSE_SOFTWARE_TYPE_KNOWN.some(item => item.id === software)) return '请选择软件类型';
  if (apply !== 3 && !text('service_company')) return '请选择或填写服务单位';
  if (text('remark').length > 200) return '备注不能超过200字';
  if (visibility.seller && !text('seller_user'))
    return '请先完善项目信息-合同信息-销售负责人';
  if (!text('pro_name')) return devEnvTest ? '请输入子系统名称' : '请选择子系统';
  if (!devEnvTest && !text('subsystem_id')) return '请选择子系统';
  if (visibility.contractCode && !text('contract_code')) return '请选择销售合同';
  if (apply === 3) {
    if (![1, 2, 3, 4].includes(number('project_cooperation_mode') ?? -1)) return '请选择项目合作模式';
    if (!text('operator_name')) return '请输入车场运营商';
    if (devEnvTest && !text('pro_user')) return '请输入项目负责人';
    if (!text('applyCode') || !validApplicationLink(values.applyOnlineUrl)) return '请点击填写开放平台申请资料';
  }
  if (visibility.mpgs && ![1, 2, 3].includes(number('mpgsType') ?? -1)) return '请选择MPGS类型';
  if (visibility.cloud && ![1, 2, 3, 4].includes(number('cloudAccesstype') ?? -1)) return '请选择云门禁类型';
  if (visibility.registration && ![0, 1, 2, 3].includes(number('resign_type') ?? -1)) return '请选择注册类型';
  if (apply === 0 && number('resign_type') === 1 && !text('park_code'))
    return '所选子系统缺少正式业务车场编码，请先点击「编辑子系统」补充业务系统ParkCode';
  if (visibility.mac && (software === 0 || software === 1) && !text('mac_addr')) return '请输入MAC地址';
  if (visibility.mac && text('mac_addr') && !/^(?:[a-f0-9]{12}|[a-f0-9]{2}([:-])(?:[a-f0-9]{2}\1){4}[a-f0-9]{2})$/i.test(text('mac_addr')))
    return 'MAC地址格式有误，请输入单个地址，如 00:11:22:33:44:55';
  if (visibility.projectNumber && !text('pro_sno')) return '请输入项目编号';
  if (visibility.channels && software === 2) {
    const channels = values.channel_result;
    if (!Array.isArray(channels) || !channels.length) return '请选择申请通道并点击填写mac地址';
    if (channels.some(channel => !channel || typeof channel !== 'object' || !String(channel.channel_mac ?? '').trim()))
      return '所选通道mac地址不能为空';
  }
  if (apply === 1 && !LICENSE_DAY_OPTIONS.some(option => option.value === number('valid_days'))) return '请选择有效天数';
  if (apply === 0 && ![0, -1].includes(number('expire_time') ?? 1)) return '请选择授权时间';
  if (apply === 2 || (apply === 0 && number('expire_time') === 0)) {
    const range = values.time_range;
    if (!Array.isArray(range) || range.length !== 2 || range.some(value => value === null || value === undefined))
      return '请选择起始时间';
    const day = (value: unknown) => {
      const iso = String(value).slice(0, 10);
      const date = Date.parse(iso);
      return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === iso ? date : NaN;
    };
    const start = day(range[0]);
    const end = day(range[1]);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return '结束日期必须晚于开始日期';
  }
  if (apply === 0 && number('resign_type') === 1) {
    if (Array.isArray(values.extension_projects) && values.extension_projects.length) {
      if (software !== 7) return '仅智汇云延期可追加子系统';
      const ids = values.extension_projects.map(row => row?.subsystem_id);
      if (ids.includes(values.subsystem_id)) return '其他延期子系统不能包含主子系统';
      if (new Set(ids).size !== ids.length) return '延期子系统不能重复';
    }
  }
  if (apply === 0 && software === 3 && !text('remark')) return '申请智泊云请备注具体原因';
  if (apply === 2) {
    const functions = values.check_func;
    if (functions !== undefined && (!Array.isArray(functions) || functions.some(value => typeof value !== 'string')))
      return '申请功能格式不正确';
    const selected = (functions ?? []) as string[];
    if (!selected.length || selected.some(name => !name.trim())) return '请选择申请功能';
    if (new Set(selected).size !== selected.length) return '申请功能不能重复';
    if (selected.length > 1 && selected.some(exclusiveFunction)) return '所选功能需单独申请';
    if (needsCloudChannels(Number(software), values.park_code, selected) &&
      (!Array.isArray(values.cloud_channel_ids) || !values.cloud_channel_ids.length)) return '请选择云车场通道明细';
    if (Array.isArray(values.erp_order_list)) {
      for (const row of values.erp_order_list) {
        if (!row || !Number.isSafeInteger(row.useQuantity) || row.useQuantity < 1) return '本次使用数量至少为1';
        if (String(row.material_name).includes('移动云对讲') && !row.selectedChannels?.length) return '请选择移动云对讲通道';
      }
    }
    if (selected.some(value => value === '非艾支付支付服务' || value === '【付费】支付服务') && !['是', '否'].includes(text('customer_private_flag')))
      return '请选择客户是否使用私人账号';
    if (selected.includes('【付费】MPGS反向寻车小程序') && !['艾科小程序', '客户小程序'].includes(text('programs_type'))) return '请选择关联小程序类型';
    const hasFiles = Array.isArray(values.file_list) && values.file_list.length > 0;
    if (selected.includes('非艾支付渠道申请') || selected.includes('非艾支付进件入口申请')) {
      if (![0, 1, 2, 3, 4, 5, 6].includes(number('channel_apply_reason') ?? -1)) return '请选择非艾支付渠道申请原因';
      if (number('channel_apply_reason') === 6 && !text('remark')) return '请填写非艾支付渠道申请原因';
      if (selected.includes('非艾支付渠道申请') && !hasFiles) return '请上传申请文件';
    }
    if (selected.includes('支付渠道调整申请')) {
      if (![0, 1, 2, 3, 4, 5].includes(number('channel_adjust_reason') ?? -1)) return '请选择支付渠道调整申请原因';
      if (number('channel_adjust_reason') === 5 && !text('remark')) return '请填写支付渠道调整申请原因';
      if (!hasFiles) return '请上传申请文件';
    }
  }
  return null;
}
