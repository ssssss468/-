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

/** Read-only operational information for staff assigned to this work order. */
export interface MobileWorkInfo {
  /** Complete current details from the caller's existing authorized fields read. */
  readonlyDetails?: DeliveryReadonlyDetails;
  contractNo?: string | null;
  contractName?: string | null;
  salesName?: string | null;
  salesUserId?: string | null;
  materialRows?: { serviceMaterialCode: string; materialList: string }[];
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
