import type { DeliveryActionTicket } from './ticket-actions';
import { constructionTransferAllowed, debuggingTransferAllowed } from './ticket-actions';

export const DELIVERY_EDITABLE_FIELDS = [
  'serviceLevel',
  'plannedConstructionStart',
  'plannedConstructionEnd',
  'constructionChecklistUrl',
  'serviceAddress',
  'operatorInfo',
  'parkingContact',
  'parkingContactPhone',
  'constructionStaffId',
  'debugStaffId',
  'assistDebugStaffId',
  'constructionProjectLists',
  'debugProjectLists',
] as const;

export type DeliveryEditableField = (typeof DELIVERY_EDITABLE_FIELDS)[number];

export const DELIVERY_EDITABLE_FIELD_LABELS: Record<DeliveryEditableField, string> = {
  serviceLevel: '服务等级',
  plannedConstructionStart: '预期施工开始时间',
  plannedConstructionEnd: '预期施工结束时间',
  constructionChecklistUrl: '施工清单',
  serviceAddress: '服务地址',
  operatorInfo: '运营/使用方',
  parkingContact: '现场联系人',
  parkingContactPhone: '现场联系人联系方式',
  constructionStaffId: '施工服务商',
  debugStaffId: '调试服务商',
  assistDebugStaffId: '协助调试服务商',
  constructionProjectLists: '施工交底资料',
  debugProjectLists: '调试交底资料',
};

export interface DeliveryFieldEditActor {
  manager: boolean;
  internal: boolean;
  staffId: string | null;
  permissions: ReadonlySet<string>;
  projectManagerStaffId: string;
  constructionStaffId: string;
  debugStaffId: string;
  assistDebugStaffId: string;
  needConstruction: boolean | null;
  dispatchMode: string | null;
  externalDebugging: boolean;
  ticket: DeliveryActionTicket;
}

const ENDED_STATUSES = ['completed', 'closed', 'cancelled'];

/** 按角色/权限/工单关系计算当前操作人可编辑的工单字段。 */
export function editableDeliveryFields(actor: DeliveryFieldEditActor): DeliveryEditableField[] {
  if (actor.manager) return [...DELIVERY_EDITABLE_FIELDS];
  if (ENDED_STATUSES.includes(actor.ticket.status)) return [];
  const has = (code: string) => actor.permissions.has(code);
  const constructionGroup = actor.internal && (
    has('delivery_construction:transfer') ||
    has('delivery_construction:review') ||
    has('delivery_construction:execute_any')
  );
  const debuggingGroup = actor.internal && (
    has('delivery_debugging:transfer') ||
    has('delivery_debugging:execute_any') ||
    has('delivery_debugging:external_transfer') ||
    has('delivery_debugging:external_execute')
  );
  const staffId = actor.staffId;
  const projectManager = actor.internal && !!staffId && staffId === actor.projectManagerStaffId;
  const assignedConstruction = actor.internal && !!staffId && staffId === actor.constructionStaffId;
  const assignedDebug = actor.internal && !!staffId && staffId === actor.debugStaffId;
  const assignedAssist = actor.internal && !!staffId && staffId === actor.assistDebugStaffId;
  const related = projectManager || constructionGroup || debuggingGroup ||
    assignedConstruction || assignedDebug || assignedAssist;
  const keys = new Set<DeliveryEditableField>();
  const add = (...fields: DeliveryEditableField[]) => {
    for (const field of fields) keys.add(field);
  };
  if (related) add('serviceLevel', 'serviceAddress', 'operatorInfo', 'parkingContact', 'parkingContactPhone');
  if (actor.needConstruction !== false && (projectManager || constructionGroup || assignedConstruction)) {
    add('plannedConstructionStart', 'plannedConstructionEnd', 'constructionChecklistUrl', 'constructionProjectLists');
  }
  if (actor.dispatchMode !== 'none' && (projectManager || constructionGroup || debuggingGroup || assignedDebug)) {
    add('debugProjectLists');
  }
  if (constructionGroup && constructionTransferAllowed(actor.ticket)) add('constructionStaffId');
  if (debuggingTransferAllowed(actor.ticket) && (
    constructionGroup ||
    debuggingGroup ||
    (projectManager && !actor.externalDebugging) ||
    assignedDebug
  )) {
    add('debugStaffId', 'assistDebugStaffId');
  }
  return DELIVERY_EDITABLE_FIELDS.filter(field => keys.has(field));
}
