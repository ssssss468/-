export const LICENSE_PARK_CODE_WIDGET = 'widget17333032187190001';
export const LICENSE_EXTENSION_WIDGET = 'widget17472172773460001';
export const LICENSE_EXTENSION_PARK_CODE_WIDGET = 'widget17472173115890001';

export type LicenseParkCodeTargetStatus =
  | 'completed'
  | 'already'
  | 'missing'
  | 'conflict'
  | 'invalid_target'
  | 'failed';

export interface LicenseParkCodeTargetResult {
  targetId: string;
  source: 'main' | 'extension';
  rowIndex: number | null;
  submittedCode: string;
  approvedCode: string;
  previousOfficialCode: string;
  officialCode: string;
  status: LicenseParkCodeTargetStatus;
  message: string;
  updatedAt: string;
  evidence: {
    instanceCode: string;
    widgetId: string;
  };
}

export interface LicenseParkCodeBackfillState {
  version: 1;
  instanceCode: string;
  approvalStatus: 'APPROVED';
  status: 'in_progress' | 'completed' | 'partial' | 'missing' | 'conflict' | 'blocked' | 'failed';
  results: LicenseParkCodeTargetResult[];
  attempts: number;
  lastAttemptAt: string | null;
  completedAt: string | null;
  message: string;
}

export const LICENSE_PARK_CODE_STATUS_LABELS: Record<LicenseParkCodeBackfillState['status'], string> = {
  in_progress: '待回填',
  completed: '已回填',
  partial: '部分回填',
  missing: '审批编码待补充',
  conflict: '编码冲突待核实',
  blocked: '目标待核实',
  failed: '回填失败，可重试',
};

export const LICENSE_PARK_CODE_TARGET_STATUS_LABELS: Record<LicenseParkCodeTargetStatus, string> = {
  completed: '已回填',
  already: '已一致',
  missing: '待补充',
  conflict: '冲突待核实',
  invalid_target: '目标待核实',
  failed: '失败可重试',
};
