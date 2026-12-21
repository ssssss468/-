import type { BusinessRecord, ListResult, ResponsibilityQuery } from './api.interface';

export const SERVICE_CONTRACT_TYPES = ['销售合同', '延保合同'] as const;
export const CLAUSE_VERIFICATION_STATUSES = ['已核实', '待核实', '已停用'] as const;

export interface ContractResponsibilityQuery extends ResponsibilityQuery {
  contractType?: string;
  clauseStatus?: string;
  recordSource?: string;
  refresh?: boolean;
}

export interface ContractResponsibilityBatchQuery extends ContractResponsibilityQuery {
  contractNo?: string;
  unassigned?: boolean;
}

export interface ContractResponsibilityGroup {
  contractNo: string;
  clause?: BusinessRecord;
  clauseCount: number;
  batchCount: number;
  registeredOutboundNumbers?: string[];
  activeCount: number;
  pendingCount: number;
}

export interface ContractResponsibilityResult {
  snapshotStatus?: 'ready' | 'refreshing' | 'failed' | 'preparing';
  snapshotUpdatedAt?: string;
  items: ContractResponsibilityGroup[];
  total: number;
  hasMore: boolean;
  nextCursor?: string;
  unassignedCount: number;
}

export interface ContractResponsibilityBatchResult extends ListResult {
  contractNo?: string;
  unassigned: boolean;
}

export function needsOutboundNo(rule: string): boolean {
  return /^设备(?:发货|签收)日/.test(rule.trim());
}

export interface CreateResponsibilityBatchRequest {
  contractNo: string;
  clauseId: string;
  projectId?: string;
  startRule: string;
  outboundNo?: string;
  startDate: string;
  endDate: string;
  requestId: string;
}
