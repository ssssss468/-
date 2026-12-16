import { LICENSE_CHANNEL_ADJUST_REASONS, LICENSE_CHANNEL_APPLY_REASONS, LICENSE_DAY_OPTIONS, LICENSE_FUNC_EXCLUSIVE, licenseVisibility } from './license.interface';
import { licenseAttachmentsError } from './license-attachments';

export function licenseSubmissionError(values: Record<string, unknown>): string | null {
  const text = (key: string) => values[key] === undefined || values[key] === null ? '' : String(values[key]).trim();
  const number = (key: string) => text(key) === '' ? undefined : Number(values[key]);
  const reasonValue = (key: string) => {
    const value = values[key];
    return value === undefined || value === null ? undefined : typeof value === 'string' ? value.trim() : Number(value);
  };
  const apply = number('apply_type');
  if (apply === undefined || !Number.isInteger(apply) || apply < 0 || apply > 2) return '请选择申请类型';
  const software = number('software_type');
  if (software === undefined || !Number.isInteger(software) || software < 0) return '请选择软件类型';
  const attachmentError = licenseAttachmentsError(values.file_list);
  if (attachmentError) return attachmentError;
  const visibility = licenseVisibility(apply, software, number('expire_time'), number('equipment_brand'));
  if (!text('seller_user')) return '请先完善项目信息-合同信息-销售负责人';
  if (!text('pro_name') || !text('subsystem_id')) return '请输入子系统名称';
  if (!text('service_company')) return '请输入服务单位';
  if (!text('contract_code')) return '请选择合同信息';
  if (text('applicant_unit_name') === '') return '请选择申请人所属部门/单位信息';
  if (text('applicant_contact') === '') return '请输入艾服务申请人联系方式';
  if (apply < 2 && !text('dealer_name')) return '请输入经销商名称';
  if (apply < 2) {
    const departments = values.applicant_departments;
    const openIds = Array.isArray(departments)
      ? departments.map(item => String((item as { larkDepartmentID?: unknown })?.larkDepartmentID ?? '').trim())
      : String((departments as { larkDepartmentID?: unknown })?.larkDepartmentID ?? '').trim() === ''
        ? []
        : [String((departments as { larkDepartmentID?: unknown }).larkDepartmentID)];
    if (!openIds.length || openIds.some(id => !id)) return '请选择申请人部门（保留飞书部门ID）';
    if (!/^\d{1,30}$/.test(text('follow_up_contact_ids'))) return '请选择日常跟进人员';
  }
  if (apply === 2) {
    const reasonValue = (key: string) => {
      const value = values[key];
      return value === undefined || value === null ? undefined : typeof value === 'string' ? value.trim() : Number(value);
    };
    if (!/^\d{1,30}$/.test(text('salesman_contact_ids')))
      return '请选择业务员平台账号';
    if (!['是', '否'].includes(text('meets_ten_parks'))) return '请选择是否达到10个车场';
    if (!['是', '否'].includes(text('confirmed_open'))) return '请选择是否确认开通';
    const hasFiles = Array.isArray(values.file_list) && values.file_list.length > 0;
    if (!hasFiles) return '请上传申请文件，用于生成申请文件链接';
  }
  if (!text('authorization_description')) return '请输入授权说明';
  if (visibility.mpgs && !text('mpgsType')) return '请选择MPGS类型';
  if (visibility.cloud && !text('cloudAccesstype')) return '请选择云门禁类型';
  if (visibility.registration && ![0, 1, 2, 3].includes(number('resign_type') ?? -1)) return '请选择注册类型';
  if (visibility.mac) {
    if (!text('mac_addr')) return '请输入mac地址';
    if (/\s/.test(text('mac_addr'))) return 'MAC地址格式有误，只能输入一个';
  }
  if (visibility.brand && ![1, 2, 3].includes(number('equipment_brand') ?? -1)) return '请选择设备品牌';
  if (visibility.otherBrand && !text('equipment_brand_other')) return '请输入设备其他品牌';
  if (visibility.projectNumber && !text('pro_sno')) return '请输入项目编号';
  if (visibility.channels) {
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
    const start = Date.parse(String(range[0]));
    const end = Date.parse(String(range[1]));
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return '起始时间无效或结束早于开始';
  }
  if (apply === 0 && number('resign_type') === 1) {
    if (Array.isArray(values.extension_projects) && values.extension_projects.some(project =>
      project && typeof project === 'object' && String(project.pro_name ?? '').trim() === text('pro_name')))
      return '其他延期项目不能包含主项目';
  }
  if (apply === 0 && software === 3 && !text('remark')) return '申请智泊云请备注具体原因';
  const functions = values.check_func;
  if (functions !== undefined && (!Array.isArray(functions) || functions.some(value => typeof value !== 'string')))
    return '申请功能格式不正确';
  const selected = (functions ?? []) as string[];
  if (!selected.length) return '请选择申请功能';
  if (selected.length > 1) {
    if (selected.some(value => LICENSE_FUNC_EXCLUSIVE.slice(0, 3).includes(value))) return '此功能不允许与其他功能同时申请';
    if (selected.includes('非艾支付支付服务')) return '【非艾支付支付服务】需单独申请';
    if (selected.some(value => value.includes('云托管服务'))) return '【云托管服务】需单独申请';
  }
  if (selected.includes('非艾支付支付服务') && !text('customer_private_flag')) return '请选择客户是否使用私人账号';
  if (selected.includes('【付费】MPGS反向寻车小程序') && !text('programs_type')) return '请选择关联小程序类型';
  if (apply === 2) {
    const hasFiles = Array.isArray(values.file_list) && values.file_list.length > 0;
    if (selected.includes('非艾支付渠道申请')) {
      const reason = reasonValue('channel_apply_reason');
      const known = typeof reason === 'string'
        ? LICENSE_CHANNEL_APPLY_REASONS.some(option => option.label === reason)
        : LICENSE_CHANNEL_APPLY_REASONS.some(option => option.value === reason);
      if (!known) return '请选择非艾支付渠道申请原因';
      if (reason === 6 || reason === '其他（备注具体原因）') return '请填写非艾支付渠道申请原因';
      if (!hasFiles) return '请上传申请文件';
    }
    if (selected.includes('支付渠道调整申请')) {
      const reason = reasonValue('channel_adjust_reason');
      const known = typeof reason === 'string'
        ? LICENSE_CHANNEL_ADJUST_REASONS.some(option => option.label === reason)
        : LICENSE_CHANNEL_ADJUST_REASONS.some(option => option.value === reason);
      if (!known) return '请选择支付渠道调整申请原因';
      if (reason === 5 || reason === '其他') return '请填写支付渠道调整申请原因';
      if (!hasFiles) return '请上传申请文件';
    }
  }
  return null;
}
