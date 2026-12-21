export * from './responsibility-model';
export * from './contract-responsibility';
export * from './project-creation';
export * from './project-directory';

export const ENTITY_KEYS = [
  'projects',
  'parties',
  'contacts',
  'providers',
  'staff',
  'grids',
  'partyRelations',
  'contactRelations',
] as const;
export type EntityKey = (typeof ENTITY_KEYS)[number];
export const isEntityKey = (value: string): value is EntityKey =>
  (ENTITY_KEYS as readonly string[]).includes(value);
export type FieldValue = string | number | boolean | string[];
export const AFTER_SALES_OWNER_LABELS: Record<string, string> = {
  我方网格负责: '总部负责',
  服务商负责: '经销商负责',
  待核实: '待核实',
};
export const DISPATCH_SOURCES = ['项目指定', '跟随网格', '跟随经销商', '待配置'] as const;
export type DispatchSource = (typeof DISPATCH_SOURCES)[number];
export interface FieldDefinition {
  key: string;
  label: string;
  type:
    | 'text'
    | 'textarea'
    | 'date'
    | 'select'
    | 'multiSelect'
    | 'checkbox'
    | 'link';
  required?: boolean;
  options?: string[];
  optionLabels?: Record<string, string>;
  target?: EntityKey;
  multiple?: boolean;
  secondary?: boolean;
  readOnly?: boolean;
}
export interface EntityDefinition {
  key: EntityKey;
  label: string;
  nameField: string;
  description: string;
  readOnly?: boolean;
  fields: FieldDefinition[];
  columns: string[];
}
export interface BusinessRecord {
  id: string;
  name: string;
  values: Record<string, FieldValue>;
  labels: Record<string, string[]>;
  effectiveStatus?: string;
}
export interface ListResult {
  items: BusinessRecord[];
  hasMore: boolean;
  nextCursor?: string;
  total?: number;
}
export interface ListQuery {
  search?: string;
  cursor?: string;
  pageSize?: number;
  status?: string;
  city?: string;
  grid?: string;
  /** Comma-separated grid record IDs for an administrative area. */
  gridIds?: string;
  owner?: string;
  responsibility?: string;
  demo?: boolean;
  projectId?: string;
  projectName?: string;
  softwareSystem?: string;
  softwareType?: string;
  partyId?: string;
  contactId?: string;
  providerId?: string;
  all?: boolean;
}
export const RESPONSIBILITY_TYPES = [
  '设备质保',
  '维保服务',
  '其他约定服务',
] as const;
export const RESPONSIBILITY_STATUSES = [
  '服务中',
  '待生效',
  '已到期',
  '已终止',
  '状态待核实',
] as const;
export const RESPONSIBILITY_EXPIRIES = [
  'next30',
  'expired',
  'undated',
] as const;
export type ResponsibilityExpiry = (typeof RESPONSIBILITY_EXPIRIES)[number];
export const RESPONSIBILITY_EXPIRY_LABELS: Record<
  ResponsibilityExpiry,
  string
> = {
  next30: '30天内到期',
  expired: '结束日期已过',
  undated: '结束日期待补充',
};
export interface ResponsibilityQuery extends ListQuery {
  type?: string;
  verification?: string;
  expiry?: ResponsibilityExpiry;
}
export interface AppMetadata {
  entities: EntityDefinition[];
  connected: boolean;
  writesEnabled: boolean;
  demoWritesOnly: boolean;
  responsibilityBatchCreatesEnabled?: boolean;
}
export interface SaveRecordRequest {
  values: Record<string, FieldValue>;
  requestId: string;
  feishuUserId?: string;
  projectContact?: { name?: string; phone: string };
}
export interface StaffFeishuUser {
  id: string;
  name: string;
  department?: string;
}
export interface ProjectDetail {
  project: BusinessRecord;
}
export const PROJECT_RESOURCE_KEYS = [
  'subsystems',
  'contracts',
  'responsibilities',
] as const;
export type ProjectResourceKey = (typeof PROJECT_RESOURCE_KEYS)[number];
export interface ProjectResourceResult extends ListResult {
  contractUrls?: string[];
  contractCount?: number;
  warnings: string[];
}
export interface HandoverRequest {
  oldRelationId: string;
  newPartyId: string;
  effectiveDate: string;
  scope: string;
  note: string;
  contactRelationIds: string[];
  requestId: string;
}
export interface HandoverResult {
  newRelationId: string;
  completedSteps: string[];
}
export type { ContractDocumentChange, ContractOutboundChange, ContractChangePage, ExtractedServiceTerms, ResponsibilitySyncResult } from './responsibility-sync';
