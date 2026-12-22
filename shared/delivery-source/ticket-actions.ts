import { readDeliveryFieldValues } from './delivery-fields';

export type DeliveryAction = 'construction:review' | 'debugging:review' |
  'construction:transfer' | 'debugging:transfer';

export interface DeliveryActionActor {
  staffId: string | null;
  staffType: string | null;
  admin: boolean;
  permissions: ReadonlySet<string>;
}

export interface DeliveryActionTicket {
  ticketType: string;
  needConstruction: boolean | null;
  dispatchMode: string | null;
  currentNode: string | null;
  status: string;
  projectId: string | null;
  deliveryFields: unknown;
  constructionExecution?: {
    submittedAt?: string | null;
    review?: { result?: string | null } | null;
  } | null;
  debuggingExecution?: {
    receiptAt?: string | null;
    customerAt?: string | null;
    reviewRequired?: boolean | null;
    reviewResult?: string | null;
  } | null;
}

export const INTERNAL_DELIVERY_STAFF = [
  'internal_engineer', 'internal_service', 'grid_staff', 'construction_manager', 'hq_dispatcher',
] as const;

export function deliveryActionGrants(
  actor: DeliveryActionActor,
  values: unknown,
  externalDebugging = false,
) {
  const internal = !!actor.staffId && INTERNAL_DELIVERY_STAFF.some(type => type === actor.staffType);
  const denied = actor.staffType === 'provider_engineer' || (!internal && !actor.admin);
  const fields = readDeliveryFieldValues(values);
  const group = internal && (actor.permissions.has('delivery_construction:review') ||
    actor.permissions.has('delivery_construction:transfer'));
  const projectManagerBlocked = externalDebugging && actor.staffId === fields.projectManagerStaffId;
  return {
    construction: !denied && (actor.admin || group),
    externalReview: !denied && (actor.admin || group),
    debugging: !denied && !projectManagerBlocked && (actor.admin || group ||
      actor.permissions.has('delivery_debugging:transfer') ||
      (internal && (actor.staffId === fields.projectManagerStaffId || actor.staffId === fields.debugStaffId))),
  };
}

export interface DeliveryButtonActor {
  manager: boolean;
  internal: boolean;
  staffId: string | null;
  permissions: ReadonlySet<string>;
}

export interface DeliveryButtonVisibility {
  constructionReview: boolean;
  externalDebugReview: boolean;
  constructionTransfer: boolean;
  debuggingTransfer: boolean;
}

const ENDED_TICKET_STATUSES = ['completed', 'closed', 'cancelled'];

/** 施工审核/外部调试审核/施工派单/调试派单按钮的人员角色可见性（H5 与 PC 共用）。 */
export function deliveryProviderButtons(
  row: DeliveryActionTicket,
  actor: DeliveryButtonActor,
  externalDebugging: boolean,
  includeEnded = false,
): DeliveryButtonVisibility {
  const hidden: DeliveryButtonVisibility = {
    constructionReview: false,
    externalDebugReview: false,
    constructionTransfer: false,
    debuggingTransfer: false,
  };
  if (row.ticketType !== 'delivery') return hidden;
  if (!includeEnded && ENDED_TICKET_STATUSES.includes(row.status)) return hidden;
  const values = readDeliveryFieldValues(row.deliveryFields);
  const staffId = actor.staffId;
  const constructionGroup = !actor.manager && actor.internal && (
    actor.permissions.has('delivery_construction:review') ||
    actor.permissions.has('delivery_construction:transfer')
  );
  const management = actor.manager || constructionGroup;
  const projectManager = !management && actor.internal &&
    !!staffId && values.projectManagerStaffId === staffId;
  const internalDebugger = !management && actor.internal && (
    (!!staffId && values.debugStaffId === staffId) ||
    actor.permissions.has('delivery_debugging:transfer') ||
    actor.permissions.has('delivery_debugging:execute_any')
  );
  const debuggingEnabled = row.dispatchMode !== 'none';
  return {
    constructionReview: management && !!row.needConstruction,
    externalDebugReview: management && debuggingEnabled && externalDebugging,
    constructionTransfer: management && !!row.needConstruction,
    debuggingTransfer: debuggingEnabled && (
      constructionGroup ||
      actor.manager ||
      (projectManager && !externalDebugging) ||
      internalDebugger
    ),
  };
}

export function constructionTransferAllowed(row: DeliveryActionTicket): boolean {
  return row.ticketType === 'delivery' && !!row.needConstruction &&
    row.currentNode === 'construction' &&
    ['pending_dispatch', 'pending_construction', 'pending_accept', 'accepted', 'appointed', 'in_progress'].includes(row.status);
}

export function debuggingTransferAllowed(row: DeliveryActionTicket): boolean {
  if (row.ticketType !== 'delivery' || row.dispatchMode === 'none') return false;
  if (row.status === 'pending_project') return true;
  return !!row.projectId && ['construction', 'debugging'].includes(row.currentNode ?? '') &&
    ['pending_construction', 'pending_subsystem', 'pending_debug_approval', 'pending_debugging',
      'pending_accept', 'accepted', 'appointed', 'in_progress'].includes(row.status);
}

/** Shared by PC/H5 visibility and write authorization. External identities always lose management actions. */
export function deliveryTicketActions(
  row: DeliveryActionTicket, actor: DeliveryActionActor, externalDebugging: boolean,
): DeliveryAction[] {
  if (row.ticketType !== 'delivery') return [];
  const grants = deliveryActionGrants(actor, row.deliveryFields, externalDebugging);
  const actions: DeliveryAction[] = [];
  if (grants.construction && row.needConstruction &&
    row.constructionExecution?.submittedAt &&
    row.constructionExecution.review?.result === 'pending') actions.push('construction:review');
  if (grants.externalReview && externalDebugging && row.dispatchMode !== 'none' &&
    row.debuggingExecution?.receiptAt &&
    row.debuggingExecution.customerAt &&
    row.debuggingExecution.reviewRequired &&
    row.debuggingExecution.reviewResult !== 'approved') actions.push('debugging:review');
  if (grants.construction && constructionTransferAllowed(row)) actions.push('construction:transfer');
  if (grants.debugging && debuggingTransferAllowed(row)) actions.push('debugging:transfer');
  return actions;
}
