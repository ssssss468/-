import type { DeliveryReadonlyDetails } from './readonly-details';

export interface MobileWorkAttachment {
  name: string;
  url: string;
}

export interface MobileWorkRecord {
  label: string;
  submittedAt: string | null;
  files: MobileWorkAttachment[];
}

export interface MobileWorkSubsystem {
  channelCount?: number | null;
  parkingSpaceCount?: number | null;
  id: string;
  name: string;
  number?: string;
  softwareSystem?: string;
  parkcode: string | null;
  sourceParkcode: string | null;
  systemSoftware: string;
}

/** 外部施工/调试人员在 H5 工单详情可看到的字段（按需施工/调试动态展示）。 */
export const EXTERNAL_WORK_DETAIL_FIELD_LABELS: readonly string[] = [
  '销售员', '销售员联系方式', '预期施工开始时间', '预期施工结束时间',
  '施工交底资料', '施工清单', '合同名称', '调试交底资料',
  '运营/使用方', '现场联系人', '现场联系人联系方式', '服务地址',
];

export const isExternalWorkDetailField = (label: string): boolean =>
  EXTERNAL_WORK_DETAIL_FIELD_LABELS.includes(label);

/** Read-only operational information for staff assigned to this work order. */
export interface MobileWorkInfo {
  /** 外部人员视图：服务端已裁剪字段，前端仅展示白名单字段。 */
  externalRestricted?: boolean;
  /** Complete current details from the caller's existing authorized fields read. */
  readonlyDetails?: DeliveryReadonlyDetails;
  contractNo?: string | null;
  contractName?: string | null;
  salesName?: string | null;
  salesUserId?: string | null;
  materialRows?: DeliveryReadonlyDetails['materialRows'];
  longitude?: number | null;
  latitude?: number | null;
  operatorInfo?: string | null;
  parkingContact: string | null;
  parkingContactPhone: string | null;
  plannedConstructionStart: string | null;
  plannedConstructionEnd: string | null;
  constructionStaffName: string | null;
  debugStaffName: string | null;
  assistDebugStaffName: string | null;
  constructionTeamName?: string | null;
  constructionContactPhone?: string | null;
  debugTeamName?: string | null;
  debugContactPhone?: string | null;
  debugExternal?: boolean;
  projectManagerName: string | null;
  serviceLevel: string | null;
  constructionRequirement: string | null;
  debugRequirement: string | null;
  acceptanceRequirement: string | null;
  constructionChecklistUrl: string | null;
  constructionProjectListUrl?: string | null;
  constructionProjectList: string | null;
  constructionProjectLists?: { name: string; url: string }[];
  debugProjectListUrl?: string | null;
  debugProjectList: string | null;
  debugProjectLists?: { name: string; url: string }[];
  /** Historical name list remains compatible with existing clients. */
  subsystems: string[];
  /** Current formal values, read from each associated subsystem. */
  subsystemDetails?: MobileWorkSubsystem[];
  records: MobileWorkRecord[];
}
