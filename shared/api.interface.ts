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
  owner?: string;
  demo?: boolean;
  projectId?: string;
  all?: boolean;
}
export interface AppMetadata {
  entities: EntityDefinition[];
  connected: boolean;
  writesEnabled: boolean;
  demoWritesOnly: boolean;
}
export interface SaveRecordRequest {
  values: Record<string, FieldValue>;
  requestId: string;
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
