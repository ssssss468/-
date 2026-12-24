export * from './debugging-execution';
export * from './node-status';
export * from './subsystem-association';
export * from './construction-execution';
export {
  editableDeliveryFieldValuesSchema,
  SERVICE_LEVELS,
  ACCEPTANCE_REQUIREMENTS,
  ACCEPTANCE_REQUIREMENT_LABELS,
  contractDeliverySourceSchema,
  deliveryFieldValuesSchema,
  createDeliverySubsystemSchema,
  readContractDeliverySource,
  readDeliveryFieldValues,
  resolveConstructionBriefingFiles,
  resolveDebugBriefingFiles,
  manualDeliveryCreateSchema,
} from './delivery-fields';
export type {
  AcceptanceRequirement,
  ContractDeliverySource,
  DeliveryFieldValues,
  DeliveryFieldDocument,
  DeliveryFieldOptions,
  DeliverySubsystem,
  SaveDeliveryFieldsRequest,
  CreateDeliverySubsystemRequest,
  DeliveryCreateContext,
  DeliveryProjectManager,
  BriefingFileRef,
} from './delivery-fields';
export type {
  DeliveryEditableField,
  DeliveryFieldEditActor,
} from './ticket-edit-permissions';
export {
  DELIVERY_EDITABLE_FIELDS,
  DELIVERY_EDITABLE_FIELD_LABELS,
  editableDeliveryFields,
} from './ticket-edit-permissions';

// ==================== 通用分页 ====================
export interface PageParams {
  page?: number;
  pageSize?: number;
}

export interface PageResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ==================== 工单类型 ====================
export const TICKET_TYPES = ['survey', 'delivery', 'aftersales'] as const;
export type TicketType = (typeof TICKET_TYPES)[number];
export const TICKET_TYPE_LABELS: Record<TicketType, string> = {
  survey: '勘察工单',
  delivery: '交付工单',
  aftersales: '售后工单',
};
export const isTicketType = (v: string): v is TicketType =>
  (TICKET_TYPES as readonly string[]).includes(v);

// ==================== 工单来源 ====================
export const TICKET_SOURCES = [
  'manual',
  'phone',
  'wechat_portal',
  'customer_portal',
  'internal_agent',
  'dealer_report',
  'provider_report',
  'system_auto',
  'survey_to_aftersales',
] as const;
export type TicketSource = (typeof TICKET_SOURCES)[number];
export const TICKET_SOURCE_LABELS: Record<TicketSource, string> = {
  manual: '手动创建',
  phone: '电话受理',
  wechat_portal: '微信公众号',
  customer_portal: '客户门户',
  internal_agent: '内部代提',
  dealer_report: '经销商上报',
  provider_report: '服务商上报',
  system_auto: '系统自动触发',
  survey_to_aftersales: '勘察转售后',
};

// ==================== 工单状态 ====================
export const TICKET_STATUSES = [
  'pending_project',
  'pending_subsystem',
  'pending_debug_approval',
  'pending_debugging',
  'pending_internal_acceptance',
  'completed',
  'pending_customer_acceptance',
  'pending_construction',
  'pending_dispatch',
  'pending_accept',
  'accepted',
  'appointed',
  'in_progress',
  'pending_acceptance',
  'pending_follow_up',
  'pending_settle',
  'closed',
  'cancelled',
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  pending_project: '待关联项目',
  pending_subsystem: '待调试',
  pending_debug_approval: '待调试',
  pending_debugging: '待调试',
  pending_internal_acceptance: '待审核',
  completed: '已完成',
  pending_customer_acceptance: '待客户评价',
  pending_construction: '待施工',
  pending_dispatch: '待派单',
  pending_accept: '待接单',
  accepted: '已接单',
  appointed: '已预约',
  in_progress: '进行中',
  pending_acceptance: '待验收',
  pending_follow_up: '待回访',
  pending_settle: '待结算',
  closed: '已闭环',
  cancelled: '已作废',
};
export const isTicketStatus = (v: string): v is TicketStatus =>
  (TICKET_STATUSES as readonly string[]).includes(v);

// ==================== 工单优先级 ====================
export const TICKET_PRIORITIES = ['P1', 'P2', 'P3', 'P4'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export const TICKET_PRIORITY_LABELS: Record<TicketPriority, string> = {
  P1: 'P1 紧急',
  P2: 'P2 高',
  P3: 'P3 中',
  P4: 'P4 低',
};
export const isTicketPriority = (v: string): v is TicketPriority =>
  (TICKET_PRIORITIES as readonly string[]).includes(v);

// ==================== 交付工单节点 ====================
export const DELIVERY_NODES = ['construction', 'debugging', 'acceptance'] as const;
export type DeliveryNode = (typeof DELIVERY_NODES)[number];
export const DELIVERY_NODE_LABELS: Record<DeliveryNode, string> = {
  construction: '施工',
  debugging: '调试',
  acceptance: '验收',
};

// ==================== 项目状态 ====================
export const PROJECT_STATUSES = ['lead', 'active', 'building', 'operating', 'disabled'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  lead: '线索',
  active: '激活',
  building: '在建',
  operating: '运营',
  disabled: '停用',
};
export const isProjectStatus = (v: string): v is ProjectStatus =>
  (PROJECT_STATUSES as readonly string[]).includes(v);

export const PROJECT_SOURCES = ['direct_sales', 'dealer_activation'] as const;
export type ProjectSource = (typeof PROJECT_SOURCES)[number];
export const PROJECT_SOURCE_LABELS: Record<ProjectSource, string> = {
  direct_sales: '直销调试生成',
  dealer_activation: '经销商激活码生成',
};

// ==================== 商机/合同 ====================
export const DOC_TYPES = [
  'opportunity',
  'sales_contract',
  'service_contract',
  'maintenance_contract',
] as const;
export type DocType = (typeof DOC_TYPES)[number];
export const DOC_TYPE_LABELS: Record<DocType, string> = {
  opportunity: '商机',
  sales_contract: '销售合同',
  service_contract: '服务合同',
  maintenance_contract: '维保合同',
};

export const CONTRACT_STATUSES = [
  'draft',
  'effective',
  'executing',
  'completed',
  'voided',
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];
export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  draft: '草稿',
  effective: '生效',
  executing: '执行中',
  completed: '完成',
  voided: '作废',
};

export { DEBUG_MODES, DEBUG_MODE_LABELS } from './debug-mode';
import type { DebugMode } from './debug-mode';
export type { DebugMode } from './debug-mode';

export const WARRANTY_START_RULES = [
  'after_delivery',
  'after_commissioning',
  'after_acceptance',
] as const;
export type WarrantyStartRule = (typeof WARRANTY_START_RULES)[number];
export const WARRANTY_START_RULE_LABELS: Record<WarrantyStartRule, string> = {
  after_delivery: '发货后起算',
  after_commissioning: '调试后起算',
  after_acceptance: '验收后起算',
};

// ==================== 客户 ====================
export const CUSTOMER_NATURES = [
  'direct_sales',
  'dealer',
  'property_management',
  'government',
  'other',
] as const;
export type CustomerNature = (typeof CUSTOMER_NATURES)[number];
export const CUSTOMER_NATURE_LABELS: Record<CustomerNature, string> = {
  direct_sales: '直销客户',
  dealer: '经销商',
  property_management: '物业管理方',
  government: '政府',
  other: '其他',
};

export const CUSTOMER_TYPES = ['end_customer', 'channel'] as const;
export type CustomerType = (typeof CUSTOMER_TYPES)[number];
export const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = {
  end_customer: '车场管理员（终端客户）',
  channel: '渠道客户',
};

// ==================== 联系人角色 ====================
export const CONTACT_ROLES = ['project', 'onsite', 'manager'] as const;
export type ContactRole = (typeof CONTACT_ROLES)[number];
export const CONTACT_ROLE_LABELS: Record<ContactRole, string> = {
  project: '项目联系人',
  onsite: '现场联系人',
  manager: '管理方联系人',
};

export const BUSINESS_ROLES = ['manager', 'operator'] as const;
export type BusinessRole = (typeof BUSINESS_ROLES)[number];
export const BUSINESS_ROLE_LABELS: Record<BusinessRole, string> = {
  manager: '管理者',
  operator: '操作者',
};

// ==================== 人员忙碌状态 ====================
export const BUSY_STATUSES = ['idle', 'busy', 'on_leave'] as const;
export type BusyStatus = (typeof BUSY_STATUSES)[number];
export const BUSY_STATUS_LABELS: Record<BusyStatus, string> = {
  idle: '空闲',
  busy: '忙碌',
  on_leave: '休假',
};

// ==================== 定位异常标记 ====================
export const LOCATION_ABNORMALS = ['normal', 'out_of_range', 'no_location'] as const;
export type LocationAbnormal = (typeof LOCATION_ABNORMALS)[number];
export const LOCATION_ABNORMAL_LABELS: Record<LocationAbnormal, string> = {
  normal: '正常',
  out_of_range: '超范围继续',
  no_location: '无定位',
};

export const DEALER_ROLES = [
  'product_reseller',
  'aftersales_capable',
  'authorized_service',
] as const;
export type DealerRole = (typeof DEALER_ROLES)[number];
export const DEALER_ROLE_LABELS: Record<DealerRole, string> = {
  product_reseller: '低价卖产品',
  aftersales_capable: '有服务能力接售后',
  authorized_service: '授权服务商',
};

// ==================== 人员 ====================
export const STAFF_TYPES = [
  'internal_service',
  'internal_engineer',
  'grid_staff',
  'hq_dispatcher',
  'construction_manager',
  'provider_dispatcher',
  'provider_engineer',
  'dealer_service',
] as const;
export type StaffType = (typeof STAFF_TYPES)[number];
export const STAFF_TYPE_LABELS: Record<StaffType, string> = {
  internal_service: '内部客服',
  internal_engineer: '内部工程师',
  grid_staff: '网格员',
  hq_dispatcher: '总部派单员',
  construction_manager: '施工管理组',
  provider_dispatcher: '服务商派单员',
  provider_engineer: '服务商工程师',
  dealer_service: '经销商服务人员',
};
export const STAFF_SOURCES = ['internal', 'construction_management'] as const;
export type StaffSource = (typeof STAFF_SOURCES)[number];
export const STAFF_SOURCE_LABELS: Record<StaffSource, string> = {
  internal: '后台人员档案',
  construction_management: '施工管理系统',
};

// ==================== 服务商 ====================
export const PROVIDER_TYPES = ['construction_unit', 'dealer_service', 'outlet'] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];
export const PROVIDER_TYPE_LABELS: Record<ProviderType, string> = {
  construction_unit: '施工单位',
  dealer_service: '经销商服务商',
  outlet: '客服网点',
};

export const ADMISSION_STATUSES = ['pending', 'approved', 'suspended', 'eliminated'] as const;
export type AdmissionStatus = (typeof ADMISSION_STATUSES)[number];
export const ADMISSION_STATUS_LABELS: Record<AdmissionStatus, string> = {
  pending: '待审核',
  approved: '已准入',
  suspended: '暂停',
  eliminated: '淘汰',
};

export const PROVIDER_RATINGS = ['S', 'A', 'B', 'C'] as const;
export type ProviderRating = (typeof PROVIDER_RATINGS)[number];

// ==================== 设备 ====================
export const DEVICE_STATUSES = ['in_use', 'disabled', 'repairing', 'scrapped'] as const;
export type DeviceStatus = (typeof DEVICE_STATUSES)[number];
export const DEVICE_STATUS_LABELS: Record<DeviceStatus, string> = {
  in_use: '在用',
  disabled: '停用',
  repairing: '维修中',
  scrapped: '报废',
};

export const WARRANTY_STATES = ['in_warranty', 'out_of_warranty'] as const;
export type WarrantyState = (typeof WARRANTY_STATES)[number];
export const WARRANTY_STATE_LABELS: Record<WarrantyState, string> = {
  in_warranty: '保内',
  out_of_warranty: '保外',
};

// ==================== 勘察 ====================
export const SURVEY_CONCLUSIONS = ['constructible', 'conditional', 'non_constructible'] as const;
export type SurveyConclusion = (typeof SURVEY_CONCLUSIONS)[number];
export const SURVEY_CONCLUSION_LABELS: Record<SurveyConclusion, string> = {
  constructible: '可施工',
  conditional: '有条件施工',
  non_constructible: '不可施工',
};

// ==================== 派单/转派 ====================
export const DISPATCH_OP_TYPES = [
  'auto_dispatch',
  'manual_dispatch',
  'transfer',
  'reject',
  'reassign',
  'substitute',
] as const;
export type DispatchOpType = (typeof DISPATCH_OP_TYPES)[number];
export const DISPATCH_OP_TYPE_LABELS: Record<DispatchOpType, string> = {
  auto_dispatch: '自动派单',
  manual_dispatch: '人工派单',
  transfer: '转派',
  reject: '拒单',
  reassign: '改派',
  substitute: '代班承接',
};

export const DISPATCH_REASONS = [
  'busy',
  'beyond_skill',
  'far_away',
  'leave_substitute',
  'other',
] as const;
export type DispatchReason = (typeof DISPATCH_REASONS)[number];
export const DISPATCH_REASON_LABELS: Record<DispatchReason, string> = {
  busy: '忙不过来',
  beyond_skill: '超出技能范围',
  far_away: '路程远',
  leave_substitute: '休假代班',
  other: '其他',
};

// ==================== 执行记录 ====================
export const EXEC_RECORD_TYPES = [
  'checkin',
  'checkout',
  'procedure',
  'inspection',
  'fault_handle',
  'remote',
] as const;
export type ExecRecordType = (typeof EXEC_RECORD_TYPES)[number];
export const EXEC_RECORD_TYPE_LABELS: Record<ExecRecordType, string> = {
  checkin: '签到',
  checkout: '签退',
  procedure: '工序动作',
  inspection: '检查项',
  fault_handle: '故障处理',
  remote: '远程服务',
};

export const CHECKOUT_TYPES = ['finish', 'leave'] as const;
export type CheckoutType = (typeof CHECKOUT_TYPES)[number];
export const CHECKOUT_TYPE_LABELS: Record<CheckoutType, string> = {
  finish: '完工签退',
  leave: '离场签退',
};

export const ACTION_RESULTS = ['done', 'abnormal', 'skipped'] as const;
export type ActionResult = (typeof ACTION_RESULTS)[number];
export const ACTION_RESULT_LABELS: Record<ActionResult, string> = {
  done: '完成',
  abnormal: '异常',
  skipped: '跳过',
};

// ==================== 故障原因 ====================
export const FAULT_REASONS = [
  'aging',
  'human_damage',
  'power_issue',
  'network_issue',
  'software_bug',
  'install_issue',
  'other',
] as const;
export type FaultReason = (typeof FAULT_REASONS)[number];
export const FAULT_REASON_LABELS: Record<FaultReason, string> = {
  aging: '设备老化',
  human_damage: '人为损坏',
  power_issue: '供电异常',
  network_issue: '网络异常',
  software_bug: '软件缺陷',
  install_issue: '安装问题',
  other: '其他',
};

// ==================== 验收 ====================
export const ACCEPT_MODES = ['onsite_confirm', 'auto_default'] as const;
export type AcceptMode = (typeof ACCEPT_MODES)[number];
export const ACCEPT_MODE_LABELS: Record<AcceptMode, string> = {
  onsite_confirm: '现场确认',
  auto_default: '超期默认验收',
};

// ==================== 通用状态 ====================
export const ACTIVE_STATUSES = ['active', 'disabled'] as const;
export type ActiveStatus = (typeof ACTIVE_STATUSES)[number];
export const ACTIVE_STATUS_LABELS: Record<ActiveStatus, string> = {
  active: '正常',
  disabled: '停用',
};

// ==================== 实体 ====================
export interface Customer {
  id: string;
  customerNo: string;
  name: string;
  nature: CustomerNature | null;
  customerType: CustomerType | null;
  province: string | null;
  city: string | null;
  district: string | null;
  dealerRoles: string | null;
  crmCustomerId: string | null;
  status: ActiveStatus;
  remark: string | null;
  createdAt: string;
}

export interface Contact {
  id: string;
  contactNo: string;
  name: string;
  phone: string;
  customerId: string | null;
  customerName: string | null;
  projectIds: string[] | null;
  role: string | null;
  businessRoles: string | null;
  isSystemUser: boolean;
  systemAccount: string | null;
  status: ActiveStatus;
  createdAt: string;
}

export interface Contract {
  id: string;
  docNo: string;
  docType: DocType;
  title: string;
  customerId: string | null;
  customerName: string | null;
  projectId: string | null;
  projectName: string | null;
  projectLocation: string | null;
  needSiteVisit: boolean;
  debugMode: DebugMode;
  needConstruction: boolean;
  warrantyStartRule: WarrantyStartRule;
  warrantyMonths: number;
  amount: string | null;
  status: ContractStatus;
  orderNo: string | null;
  crmDocId: string | null;
  remark: string | null;
  createdAt: string;
}

export interface Device {
  createdAt: string;
  id: string;
  sn: string;
  name: string;
  model: string | null;
  projectId: string | null;
  projectName: string | null;
  contractId: string | null;
  status: DeviceStatus;
  warrantyStart: string | null;
  warrantyEnd: string | null;
  warrantyState: WarrantyState | null;
  maintenanceEnd: string | null;
  lastRepairAt: string | null;
  installedAt: string | null;
  partsBom: string | null;
}

export interface Grid {
  createdAt: string;
  id: string;
  gridNo: string;
  province: string;
  city: string;
  district: string;
  name: string;
  staffId: string | null;
  staffName: string | null;
  backupStaffId: string | null;
  backupStaffName: string | null;
  isHq: boolean;
  status: ActiveStatus;
}

export interface Staff {
  createdAt: string;
  id: string;
  staffNo: string;
  name: string;
  phone: string;
  staffType: StaffType;
  providerId: string | null;
  providerName: string | null;
  department: string | null;
  gridId: string | null;
  gridName: string | null;
  skills: string | null;
  productCategories: string | null;
  serviceRegion: string | null;
  commonLocation: string | null;
  score: number | null;
  busyStatus: BusyStatus | null;
  platformUserId: string | null;
  staffSource: StaffSource;
  status: ActiveStatus;
}

export interface Provider {
  createdAt: string;
  id: string;
  providerNo: string;
  name: string;
  providerType: ProviderType;
  admissionStatus: AdmissionStatus;
  qualificationUrl: string | null;
  constructionTypes: string | null;
  serviceRegion: string | null;
  gridIds: string[] | null;
  engineerCount: number;
  avgScore: number | null;
  settlementAccount: string | null;
  invoiceInfo: string | null;
  rating: string | null;
  status: ActiveStatus;
}

export interface Project {
  id: string;
  projectNo: string;
  name: string;
  province: string | null;
  city: string | null;
  district: string | null;
  address: string;
  customerId: string | null;
  customerName: string | null;
  managerContactId: string | null;
  managerContactName: string | null;
  siteContactId: string | null;
  siteContactName: string | null;
  status: ProjectStatus;
  needSiteVisit: boolean;
  gridId: string | null;
  gridName: string | null;
  gridStaffId: string | null;
  gridStaffName: string | null;
  warrantyStartRule: WarrantyStartRule | null;
  source: ProjectSource | null;
  projectTags: string | null;
  remark?: string | null;
  deviceCount: number;
  contractCount: number;
  ticketCount: number;
  createdAt: string;
}

export interface ExecRecord {
  deliveryNode: DeliveryNode | null;
  executionPayload: Record<string, unknown> | null;
  id: string;
  recordNo: string | null;
  ticketId: string;
  staffId: string | null;
  staffName: string | null;
  recordType: ExecRecordType;
  location: string | null;
  distanceMeters: number | null;
  locationAbnormal: LocationAbnormal | null;
  photos: string[] | null;
  checkoutType: CheckoutType | null;
  procedureName: string | null;
  actionName: string | null;
  actionResult: ActionResult | null;
  checkItemName: string | null;
  checkItemResult: string | null;
  note: string | null;
  workMinutes: number | null;
  happenedAt: string;
}

export interface DispatchRecord {
  id: string;
  dispatchNo: string | null;
  ticketId: string;
  opType: DispatchOpType;
  operatorStaffId: string | null;
  operatorName: string | null;
  fromStaffId: string | null;
  fromStaffName: string | null;
  toStaffId: string | null;
  toStaffName: string | null;
  reason: DispatchReason | null;
  reasonNote: string | null;
  scopeLevel: string | null;
  createdAt: string;
}

export interface TicketLogItem {
  id: string;
  ticketId: string;
  action: string;
  content: string | null;
  operatorId: string | null;
  operatorName: string | null;
  createdAt: string;
}

export interface TicketItem {
  serviceAddress?: string | null;
  projectManagerName?: string | null;
  salesUserId?: string | null;
  /** ERP 订单销售员姓名（无平台账号时展示姓名）。 */
  salesName?: string | null;
  contractNo?: string | null;
  id: string;
  ticketNo: string;
  title: string;
  ticketType: TicketType;
  source: TicketSource | null;
  status: TicketStatus;
  priority: TicketPriority;
  projectId: string | null;
  projectName: string | null;
  customerId: string | null;
  customerName: string | null;
  contactName: string | null;
  contactPhone: string | null;
  handlerStaffId: string | null;
  handlerStaffName: string | null;
  providerId: string | null;
  providerName: string | null;
  currentNode: DeliveryNode | null;
  expectAt: string | null;
  appointmentAt: string | null;
  inWarranty: WarrantyState | null;
  closedAt: string | null;
  createdAt: string;
  /** 交付工单各节点(施工/调试/验收)当前状态，与 H5 展示一致 */
  nodeStatuses?: import('./node-status').DeliveryNodeStatus[];
  /** 后端统一投影后的工单展示状态；所有页面只读此字段展示工单状态 */
  displayStatus?: import('./node-status').DeliveryTicketDisplayStatus;
  /** 创建人，dly_ticket._created_by 解析出的用户 ID */
  createdBy?: string | null;
}

export interface TicketNodeCounts {
  construction: number;
  debugging: number;
  acceptance: number;
}

export interface MyCreatedTicketsResponse extends PageResponse<TicketItem> {
  /** 当前查询条件下施工/调试/验收三个Tab的工单数量角标，首屏聚合返回 */
  nodeCounts?: TicketNodeCounts;
}

export interface TicketDetail extends TicketItem {
  contractId: string | null;
  contractNo: string | null;
  surveyTicketId: string | null;
  surveyTicketNo: string | null;
  deviceIds: string[] | null;
  contactId: string | null;
  assistantStaffIds: string[] | null;
  problemTypes: string | null;
  description: string | null;
  faultPhotos: string[] | null;
  province: string | null;
  city: string | null;
  district: string | null;
  serviceAddress: string | null;
  dispatchMode: string | null;
  gridId: string | null;
  needConstruction: boolean | null;
  firstResponseAt: string | null;
  firstResponseOvertime: boolean | null;
  respondNote: string | null;
  checkinAt: string | null;
  checkoutAt: string | null;
  actualStart: string | null;
  actualEnd: string | null;
  workMinutes: number | null;
  effectiveMinutes: number | null;
  isDirect: boolean | null;
  faultReason: FaultReason | null;
  solution: string | null;
  chargeAmount: string | null;
  customerSignUrl: string | null;
  reportUrl: string | null;
  rating: number | null;
  surveyConclusion: SurveyConclusion | null;
  surveyReport: string | null;
  quoteAmount: string | null;
  difficulty: string | null;
  riskNote: string | null;
  acceptMode: AcceptMode | null;
  acceptAt: string | null;
  dispatches: DispatchRecord[];
  execRecords: ExecRecord[];
  logs: TicketLogItem[];
}

// ==================== 档案请求 ====================
export interface SaveCustomerRequest {
  name: string;
  nature?: CustomerNature;
  customerType?: CustomerType;
  province?: string;
  city?: string;
  district?: string;
  dealerRoles?: string;
  crmCustomerId?: string;
  status?: ActiveStatus;
  remark?: string;
}

export interface SaveContactRequest {
  name: string;
  phone: string;
  customerId?: string;
  projectIds?: string[];
  role?: string;
  businessRoles?: string;
  isSystemUser?: boolean;
  systemAccount?: string;
  status?: ActiveStatus;
}

export interface SaveContractRequest {
  title: string;
  docType: DocType;
  customerId?: string;
  projectId?: string;
  projectLocation?: string;
  needSiteVisit?: boolean;
  debugMode?: DebugMode;
  needConstruction?: boolean;
  warrantyStartRule?: WarrantyStartRule;
  warrantyMonths?: number;
  amount?: number;
  status?: ContractStatus;
  orderNo?: string;
  crmDocId?: string;
  remark?: string;
}

export interface SaveDeviceRequest {
  sn: string;
  name: string;
  model?: string;
  projectId?: string;
  contractId?: string;
  status?: DeviceStatus;
  warrantyStart?: string;
  warrantyEnd?: string;
  maintenanceEnd?: string;
  installedAt?: string;
  partsBom?: string;
}

export interface SaveGridRequest {
  province: string;
  city: string;
  district: string;
  name?: string;
  staffId?: string;
  backupStaffId?: string;
  isHq?: boolean;
  status?: ActiveStatus;
}

export interface SaveStaffRequest {
  name: string;
  phone: string;
  staffType: StaffType;
  providerId?: string;
  department?: string;
  gridId?: string;
  skills?: string;
  productCategories?: string;
  serviceRegion?: string;
  commonLocation?: string;
  score?: number;
  busyStatus?: BusyStatus;
  status?: ActiveStatus;
}

export interface SaveProviderRequest {
  name: string;
  providerType: ProviderType;
  admissionStatus?: AdmissionStatus;
  qualificationUrl?: string;
  constructionTypes?: string;
  serviceRegion?: string;
  gridIds?: string[];
  settlementAccount?: string;
  invoiceInfo?: string;
  rating?: ProviderRating;
  status?: ActiveStatus;
}

// ==================== 项目请求 ====================
export interface SaveProjectRequest {
  name: string;
  address: string;
  province?: string;
  city?: string;
  district?: string;
  customerId?: string;
  managerContactId?: string;
  siteContactId?: string;
  status?: ProjectStatus;
  needSiteVisit?: boolean;
  gridId?: string;
  warrantyStartRule?: WarrantyStartRule;
  projectTags?: string;
  remark?: string;
}

export interface ProjectListParams extends PageParams {
  status?: string;
  keyword?: string;
}

export interface ContractListParams extends PageParams {
  docType?: string;
  status?: string;
  keyword?: string;
}

// ==================== 工单请求 ====================
export interface TicketListParams extends PageParams {
  ticketNo?:string; projectName?:string; projectManagerName?:string; salesUserId?:string; salesName?:string; contractNo?:string; currentNode?:string; constructionStatus?:string; debuggingStatus?:string; acceptanceStatus?:string; createdFrom?:string; createdTo?:string;
  ticketType?: string;
  status?: string;
  keyword?: string;
  handlerStaffId?: string;
}

export interface CreateSurveyTicketRequest {
  title?: string;
  projectId?: string;
  contractId?: string;
  contactId?: string;
  contactName: string;
  contactPhone: string;
  expectAt?: string;
  description?: string;
  priority?: TicketPriority;
  province?: string;
  city?: string;
  district?: string;
  serviceAddress?: string;
}

export type CreateDeliveryTicketRequest = import('./delivery-fields').ManualDeliveryCreate;

export interface CreateAftersalesTicketRequest {
  title?: string;
  projectId: string;
  deviceIds?: string[];
  contactId?: string;
  contactName: string;
  contactPhone: string;
  source: TicketSource;
  problemTypes?: string;
  description: string;
  faultPhotos?: string[];
  priority?: TicketPriority;
  serviceAddress?: string;
  expectAt?: string;
}

export interface DispatchTicketRequest {
  opType: DispatchOpType;
  staffId?: string;
  providerId?: string;
  operatorStaffId?: string;
  assistantStaffIds?: string[];
  reason?: DispatchReason;
  reasonNote?: string;
}

export interface AcceptTicketRequest {
  appointmentAt?: string;
  note?: string;
}

export interface RespondTicketRequest {
  note?: string;
}

export interface CheckinRequest {
  location?: string;
  photos?: string[];
  distanceMeters?: number;
  locationAbnormal?: LocationAbnormal;
}

export interface CheckoutRequest {
  checkoutType: CheckoutType;
  workMinutes?: number;
  photos?: string[];
  note?: string;
}

export interface SurveySubmitRequest {
  conclusion: SurveyConclusion;
  surveyReport: string;
  quoteAmount?: number;
  difficulty?: string;
  riskNote?: string;
}

export interface SurveyConfirmRequest {
  approve: boolean;
  note?: string;
}

export interface ProcedureSubmitRequest {
  procedureName?: string;
  actionName: string;
  actionResult: ActionResult;
  note?: string;
  photos?: string[];
  workMinutes?: number;
  advanceNode?: boolean;
}

export interface InspectionSubmitRequest {
  checkItemName: string;
  checkItemResult: string;
  note?: string;
  photos?: string[];
}

export interface ProjectConfirmRequest {
  name: string;
  address: string;
  province: string;
  city: string;
  district: string;
  customerId?: string;
  managerContactId?: string;
  siteContactId?: string;
}

export interface AcceptanceRequest {
  acceptMode: AcceptMode;
  note?: string;
}

export interface FaultHandleRequest {
  faultReason: FaultReason;
  solution: string;
  chargeAmount?: number;
}

export interface CompleteRequest {
  reportUrl?: string;
  customerSignUrl?: string;
  note?: string;
}

export interface ReviewRequest {
  rating?: number;
  approve: boolean;
  note?: string;
}

export interface CancelTicketRequest {
  reason: string;
}

// ==================== 工作台 ====================
export interface WorkbenchStats {
  surveyPending: number;
  deliveryPending: number;
  aftersalesPending: number;
  inProgress: number;
  pendingFollowUp: number;
  closedThisMonth: number;
  directRate: number;
  responseOvertimeRate: number;
  recentTickets: TicketItem[];
}

// ==================== 字典/参数 ====================
export interface SysParamItem {
  createdAt: string;
  paramKey: string;
  paramValue: string;
  remark: string | null;
  updatedAt: string;
}

export interface SysParamListResponse {
  items: SysParamItem[];
}

export interface UpdateSysParamRequest {
  paramValue: string;
}

/** 服务商系统完成施工派单后回填；revision 来自工单交接版本。 */
export interface ConstructionDispatchResultRequest {
  constructionStaffId: string;
  revision: number;
}
export interface ConstructionDispatchResultResponse {
  ticketId: string;
  constructionStaffId: string;
  status: TicketStatus;
  revision: number;
  applied: boolean;
}

/** 流程图状态口径；旧存储值只作兼容读取，不制造已完成执行记录。 */
export const getTicketStatusLabel = (
  status: TicketStatus | string,
  ticketType?: TicketType,
  currentNode?: DeliveryNode | null,
): string => {
  if (ticketType === 'delivery') {
    if (['closed', 'pending_follow_up', 'pending_settle'].includes(status)) return '已完成';
    if (currentNode === 'construction') {
      if (status === 'pending_internal_acceptance') return '待审核';
      if (status === 'pending_customer_acceptance') return '待施工客户评价';
      if (status === 'in_progress') return '施工中';
      if (['pending_accept', 'accepted', 'appointed'].includes(status)) return '待施工';
    }
    if (currentNode === 'debugging') {
      if (['pending_dispatch', 'pending_subsystem', 'pending_debug_approval', 'pending_accept', 'accepted', 'appointed'].includes(status))
        return '待调试';
      if (status === 'in_progress') return '调试中';
      if (status === 'pending_customer_acceptance') return '待客户评价';
      if (status === 'pending_internal_acceptance' || status === 'pending_acceptance')
        return '已完成';
    }
  }
  return TICKET_STATUS_LABELS[status as TicketStatus] ?? status;
};

/** 勘察、售后基础资料修改；状态与关联对象不在此接口修改。 */
export interface UpdateTicketInfoRequest {
  title: string;
  contactName: string;
  contactPhone: string;
  province: string;
  city: string;
  district: string;
  serviceAddress: string;
}
