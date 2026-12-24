export interface LicenseItem {
  id: string;
  project_name: string;
  apply_type: string;
  apply_user: string;
  apply_time: string;
  update_time?: string;
  remark: string;
  apply_status: string;
  license_code?: string;
  is_applicant?: boolean;
  /** 9527: audit_status 驱动审核/授权按钮 */
  audit_status?: number;
  /** 9527: apply_status 数字态：0待审批 1审批中 3完成 4重新提交 5拒绝 6撤回 */
  apply_status_code?: number;
  /** 9527: 有值走飞书审批流，无值走云之家 */
  feishu_flow_id?: string | null;
  feishu_status?: string | null;
  /** 9527: 后端判定的可办理标记（审核/授权按钮可见性） */
  handel_license_status?: boolean;
  apply_type_code?: number;
  software_type_code?: number;
  park_code?: string | null;
  parkcode_backfill?: unknown;
}
export interface LicenseList {
  items: LicenseItem[];
  total: number;
}
export interface LicenseConfiguration {
  readConfigured: boolean;
  writesEnabled: boolean;
  message: string;
}
export interface LicenseOptionData {
  apply_type: string[];
  resign_source: string[];
  software_type: Array<{ id: number; name: string }>;
  resign_type: string[];
  func_list: string[];
  is_dealer: boolean;
  service_company?: Array<{ name: string }>;
  service_company_source?: {
    status: 'ready' | 'unavailable';
    kind: 'legacy-license-company';
    checkedAt: string;
    message: string;
  };
}

export interface ServiceCompanyDirectory {
  source: 'legacy-9527';
  fetchedAt: string;
  companies: string[];
}
export type LicenseApprovalTaskStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'TRANSFERRED'
  | 'DONE'
  | 'WAITING';

export type LicenseApprovalNodeStatus =
  | 'APPROVED'
  | 'PENDING'
  | 'REJECTED'
  | 'WAITING'
  | 'CC'
  | 'END';

export interface LicenseApprovalProgressPerson {
  userId: string;
  name: string;
}

export interface LicenseApprovalProgressTask {
  userId: string;
  name: string;
  status: LicenseApprovalTaskStatus;
  startTime: string | null;
  endTime: string | null;
}

export interface LicenseApprovalProgressCommentReply {
  id: string;
  userId: string;
  name: string;
  content: string;
  createTime: string | null;
}

export interface LicenseApprovalProgressComment {
  id: string;
  userId: string;
  name: string;
  kind: 'approval' | 'comment';
  content: string;
  createTime: string | null;
  replies: LicenseApprovalProgressCommentReply[];
}

export interface LicenseApprovalProgressNode {
  nodeId: string;
  name: string;
  kind: 'submit' | 'approval' | 'cc' | 'end';
  nodeType?: string;
  status: LicenseApprovalNodeStatus;
  startTime: string | null;
  endTime: string | null;
  tasks: LicenseApprovalProgressTask[];
  ccUsers: LicenseApprovalProgressPerson[];
  comments: LicenseApprovalProgressComment[];
}

export interface LicenseApprovalProgress {
  approvalName?: string;
  instanceStatus?: string;
  nodes: LicenseApprovalProgressNode[];
}

export interface TicketLicenseApplicationSummary {
  id: string;
  licenseCode: string;
  applyType: string;
  proName: string;
  applyStatus: string;
  applyStatusCode: number;
  feishuStatus: string | null;
  applicantName: string;
  createdAt: string;
}

export interface TicketLicenseApplicationList {
  items: TicketLicenseApplicationSummary[];
}

export interface TicketLicenseApplicationProgress extends LicenseApprovalProgress {
  logs: Array<{ title: string; description: string }>;
}

export interface LicenseDetailData {
  [key: string]: unknown;
  audit_status?: number;
  activation_code?: string;
  launch_time?: string[];
  examine_opinion_list?: string[];
  erp_order_list?: Array<{ erp_number?: string; [k: string]: unknown }>;
  channel_result?: Array<{ channel_name?: string; channel_mac?: string; file_list?: unknown[] }>;
}

/* ========== 9527 原始静态枚举（app.js 提取，字典未接通时兜底） ========== */

/** 申请类型：0常规 1特批 2平台功能 3开放平台接口申请；4=隐藏分支（必传文件） */
export const LICENSE_APPLY_TYPE_FALLBACK = [
  { id: 0, name: '常规软件授权' },
  { id: 1, name: '特批授权' },
  { id: 2, name: '平台功能申请' },
  { id: 3, name: '开放平台接口申请' },
];
export const LICENSE_APPLY_TYPE_FILTER = LICENSE_APPLY_TYPE_FALLBACK;

/** 软件类型静态兜底（9527 pro_software_type）；7/8/10/11/12 以运行时字典为准 */
export const LICENSE_SOFTWARE_TYPE_FALLBACK = [
  { id: 0, name: 'ACMS' },
  { id: 1, name: 'MPGS' },
  { id: 2, name: 'MQTT/嵌入式' },
  { id: 3, name: '智泊云' },
  { id: 4, name: 'PGS' },
  { id: 5, name: 'P600' },
  { id: 6, name: 'P500' },
  { id: 7, name: '智汇云' },
  { id: 8, name: '云门禁' },
  { id: 9, name: 'RPMS' },
  { id: 10, name: '定制固件三方系统' },
  { id: 11, name: 'TCP对接三方系统' },
  { id: 12, name: 'SDK对接三方系统' },
  { id: 13, name: '本地门禁' },
  { id: 14, name: '全域管理平台' },
  { id: 15, name: '城市诱导' },
  { id: 16, name: '充电平台' },
];
/** 使用已确认的软件编号，不重复追加已包含的云门禁。 */
export const LICENSE_SOFTWARE_TYPE_KNOWN = LICENSE_SOFTWARE_TYPE_FALLBACK;
export const normalizeLicenseSoftwareName = (value: string) => value.replace(/\s/g, '').toLowerCase();

/** 注册类型静态兜底（9527 license_reg_type；字典 resign_type 按 index 即 id） */
export const LICENSE_REG_TYPE_FALLBACK = ['首次注册', '延期', '变更', '特殊注册'];

/** 注册性质（9527 license_reg_nature；resign_source 字典兜底） */
export const LICENSE_REG_SOURCE_FALLBACK = ['工程调试', '内部注册', '质保内注册'];

export const LICENSE_MPGS_OPTIONS = [
  'MPGS（基础、3D寻车）',
  'MPGS-V2(高位枪版)',
  'MPGS-V3(室外版)',
].map((label, index) => ({ label, value: index + 1 }));
export const LICENSE_CLOUD_OPTIONS = [
  '云门禁B-ACMS_C（＜2000人、＜10台）',
  '云门禁B-ACMS_C/IMD（付费，4000人，30台）',
  '云门禁B-ACMS_C/AVC（付费，6000人，50台）',
  '云门禁B-ACMS_C/PRO（付费，人数、设备不限）',
].map((label, index) => ({ label, value: index + 1 }));
export const LICENSE_EXPIRY_OPTIONS = [
  { label: '限时', value: 0 },
  { label: '永久', value: -1 },
];
export const LICENSE_BRAND_OPTIONS = ['艾科', '中性', '其他'].map((label, index) => ({
  label,
  value: index + 1,
}));
export const LICENSE_DAY_OPTIONS = [
  { label: '7天', value: 7 },
  { label: '15天', value: 15 },
  { label: '30天', value: 30 },
  { label: '大于30天', value: 60 },
];
/** 开发环境（9527 用字符串语义判断 === "测试环境"） */
export const LICENSE_DEV_ENV_OPTIONS = ['正式环境（包含测试环境）', '测试环境'].map((label) => ({
  label,
  value: label,
}));
/** 项目合作模式（9527 project_cooperation_mode_list） */
export const LICENSE_COOP_MODE_OPTIONS = ['设备买卖', '时长置换', '承包运营', '服务分期'].map(
  (label, index) => ({ label, value: index + 1 }),
);
export const licenseCoopModeLabel = (value: unknown) =>
  LICENSE_COOP_MODE_OPTIONS.find(option => String(option.value) === String(value))?.label;
/** 平台功能静态兜底（9527 func_list 8 项；互斥校验功能名以运行时字典为准） */
export const LICENSE_FUNC_FALLBACK = [
  '线上支付',
  '电子优惠券',
  '电子发票',
  '活动优惠',
  '车场积分',
  '优惠抵扣',
  '反向寻车',
  '运城值班',
];
/** 财务审核意见（9527 finance_list，audit_status=2 时使用） */
export const LICENSE_FINANCE_OPTIONS = [
  { id: 1, name: '同意' },
  { id: 2, name: '未收完款' },
  { id: 3, name: '申请期限超过质保期' },
  { id: 4, name: '其他' },
];
/** 非艾支付渠道申请原因（9527 channel_apply_reasons） */
export const LICENSE_CHANNEL_APPLY_REASONS = [
  { label: '集团指定支付渠道', value: 0 },
  { label: '私户，开PP支付/小微', value: 1 },
  { label: '执照问题无法申请艾支付', value: 2 },
  { label: '建行黑名单无法申请艾支付', value: 3 },
  { label: '智慧岗亭不支持艾支付，申请微信商户', value: 4 },
  { label: '客户单方原因使用非艾支付', value: 5 },
  { label: '其他（备注具体原因）', value: 6 },
];
export const LICENSE_CHANNEL_ADJUST_REASONS = [
  { label: '开通微信、支付宝无感', value: 0 },
  { label: '同类商户号切换', value: 1 },
  { label: '车场复用已有商户号', value: 2 },
  { label: '关闭支付渠道（非艾支付）', value: 3 },
  { label: '关闭艾支付', value: 4 },
  { label: '其他', value: 5 },
];
/** 平台功能互斥：这些功能不允许与其他功能同时申请（9527 testForm） */
export const LICENSE_FUNC_EXCLUSIVE = [
  'ACMS/MPGS/RPMS项目上线一点停(2.0)',
  'ACMS项目上线一点停(3.0)',
  'ACMS项目上线一点停(2.0转3.0)',
  '非艾支付支付服务',
  '【付费】支付服务',
  '【体验】云托管服务',
  '【付费】云托管服务（基础版）',
  '【付费】云托管服务（标准版）',
  '【付费】云托管服务（旗舰版）',
  '【付费】云托管服务（自营车场）',
];

/** 申请状态码（9527）：0待审批 1审批中 3完成 4重新提交 5拒绝 6撤回 */
export const LICENSE_APPLY_STATUS_OPTIONS = [
  { label: '全部', value: -1 },
  { label: '待审批', value: 0 },
  { label: '审批中', value: 1 },
  { label: '完成', value: 3 },
  { label: '重新提交', value: 4 },
  { label: '拒绝', value: 5 },
  { label: '撤回', value: 6 },
];
export const LICENSE_APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type LicenseApprovalStatus = (typeof LICENSE_APPROVAL_STATUSES)[number];
export const isLicenseApprovalStatus = (value: string): value is LicenseApprovalStatus =>
  (LICENSE_APPROVAL_STATUSES as readonly string[]).includes(value);
export const LICENSE_APPROVAL_STATUS_LABELS: Record<LicenseApprovalStatus, string> = {
  PENDING: '审批中',
  APPROVED: '通过',
  REJECTED: '驳回',
};
export const LICENSE_APPROVAL_STATUS_OPTIONS = LICENSE_APPROVAL_STATUSES.map(value => ({
  label: LICENSE_APPROVAL_STATUS_LABELS[value],
  value,
}));

export const LICENSE_STATUS_LABEL: Record<number, string> = {
  0: '待审批',
  1: '审批中',
  3: '完成',
  4: '重新提交',
  5: '拒绝',
  6: '撤回',
};

/**
 * 申请通道：仅常规软件授权(0)、特批授权(1)（含历史隐藏分支4）且软件为 MQTT/嵌入式(2) 或 TCP对接三方系统(11)。
 * 平台功能申请走云车场通道，开放平台接口申请(3)独立入口无此字段。
 */
export const licenseChannelsVisible = (apply: number, software?: number | null) =>
  [0, 1, 4].includes(apply) && [2, 11].includes(software ?? -1);

/**
 * 9527 字段显隐精确谓词（逐条对照 app.js render 三元条件，不是推断）。
 * apply: 申请类型 id；software: 软件类型 id；expiry: 授权时间；brand: 设备品牌；devEnvTest: 开发环境==='测试环境'
 */
export function licenseVisibility(
  apply: number,
  software?: number,
  expiry?: number,
  brand?: number,
  devEnvTest = false,
) {
  return {
    /** 开发环境：apply=3 */
    devEnv: apply === 3,
    /** 子系统名称（开放平台测试环境单独实例） */
    proNameTestEnv: apply === 3 && devEnvTest,
    /** 关联项目：非测试环境 */
    relatedProject: !devEnvTest,
    /** 软件系统：常规/特批/平台功能非测试环境；开放平台接口申请（测试环境可选，正式环境由子系统带出） */
    softwareSystem: apply === 3 || ([0, 1, 2, 4].includes(apply) && !devEnvTest),
    /** 软件类型：非测试环境（开放平台正式环境由子系统带出；测试环境仍按开放平台定义选择） */
    software: !devEnvTest,
    mpgs: [0, 1].includes(apply) && software === 1,
    cloud: [0, 1].includes(apply) && software === 8,
    /** 销售负责人主实例：非测试环境 */
    seller: !devEnvTest,
    /** 销售负责人测试环境实例：apply=3 && 测试环境 */
    sellerTestEnv: apply === 3 && devEnvTest,
    /** 车场编码：apply != 3 */
    parkCode: apply !== 3,
    /** 项目合作模式：apply=3 */
    coopMode: apply === 3,
    /** 注册类型（特批授权固定「特殊注册」，走 resign_type_name） */
    registration: [0, 4].includes(apply),
    specialRegistration: apply === 1,
    /** 其他申请延期子系统：apply=0 && resign_type=1(延期) && software=7 */
    extensionProjects: apply === 0 && software === 7,
    /** 合同编号：非测试环境 */
    contractCode: !devEnvTest,
    /** ERP项目名：apply != 3 */
    erpProName: apply !== 3,
    brand: apply === 0,
    otherBrand: apply === 0 && brand === 3,
    /** 开通起始时间：apply=2 */
    openTime: apply === 2,
    projectNumber: apply !== 2 && software === 5,
    projectSerial: apply !== 2 && software === 6,
    expiry: [0, 4].includes(apply),
    /** MAC：apply∈{0,1,4} && software∈{0,1,10,12} */
    mac: [0, 1, 4].includes(apply) && [0, 1, 10, 12].includes(software ?? -1),
    /** 起始时间：(apply∈{0,4}) && 限时 */
    dateRange: [0, 4].includes(apply) && expiry === 0,
    /** 有效天数：apply=1 */
    days: apply === 1,
    /** 申请功能：apply=2 */
    func: apply === 2,
    /** 项目负责人：apply=3 && 测试环境 */
    proUser: apply === 3 && devEnvTest,
    /** 车场运营商名称：apply=3 */
    operatorName: apply === 3,
    /** 申请通道：apply∈{0,1,4} && software∈{2,11} */
    channels: licenseChannelsVisible(apply, software),
    /** 申请文件：apply != 3；apply=4 必传 */
    file: apply !== 3,
  };
}
