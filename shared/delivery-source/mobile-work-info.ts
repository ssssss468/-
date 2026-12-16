export interface MobileWorkAttachment {
  name: string;
  url: string;
}

export interface MobileWorkRecord {
  label: string;
  submittedAt: string | null;
  files: MobileWorkAttachment[];
}

/** Read-only operational information for staff assigned to this work order. */
export interface MobileWorkInfo {
  operatorInfo?: string | null;
  parkingContact: string | null;
  parkingContactPhone: string | null;
  plannedConstructionStart: string | null;
  plannedConstructionEnd: string | null;
  constructionStaffName: string | null;
  debugStaffName: string | null;
  assistDebugStaffName: string | null;
  projectManagerName: string | null;
  serviceLevel: string | null;
  constructionRequirement: string | null;
  debugRequirement: string | null;
  acceptanceRequirement: string | null;
  constructionChecklistUrl: string | null;
  constructionProjectListUrl?: string | null;
  constructionProjectList: string | null;
  debugProjectListUrl?: string | null;
  debugProjectList: string | null;
  subsystems: string[];
  records: MobileWorkRecord[];
}
