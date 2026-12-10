import type { ResponsibilityQuery, ListQuery } from './api.interface';

export const RESPONSIBILITY_SOURCES = ['业务事件生成', '历史资料待核实', '人工补录'] as const;
export const SERVICE_PACKAGES = ['全包', '半包', '分项约定', '待核实'] as const;
export const RESPONSIBILITY_EVENTS = [
  '设备发货', '设备签收', '项目验收', '调试上线', '约定日期', '其他约定事件',
] as const;
export type ResponsibilityEventType = (typeof RESPONSIBILITY_EVENTS)[number];
export interface ResponsibilityLedgerQuery extends ResponsibilityQuery {
  clauseId?: string;
  recordSource?: string;
}
export interface ResponsibilityClauseQuery extends ListQuery {
  type?: string;
  contractNo?: string;
}
/** Generation input from a verified source event, never a browser supplied project name. */
export interface ResponsibilityClause {
  id: string;
  contractNo: string;
  version: string;
  type: string;
  verified: boolean;
  active: boolean;
  trigger: ResponsibilityEventType;
  periodMonths?: number;
  fixedStart?: string;
  fixedEnd?: string;
  scope: string;
  evidence: string;
  package: string;
  serviceMode: string;
  feeBoundary: string;
  startBasis: string;
}
export interface ResponsibilitySourceEvent {
  contractNo: string;
  system: string;
  eventId: string;
  /** Stable fulfilled scope / equipment batch ID; stays the same on date corrections. */
  batchId: string;
  type: ResponsibilityEventType;
  occurredOn: string;
  evidence: string;
  verified: boolean;
}
export interface ResponsibilityGenerationPlan {
  key: string;
  contractNo: string;
  clauseId: string;
  clauseVersion: string;
  batchId: string;
  start: string;
  end: string;
  snapshot: string;
}
