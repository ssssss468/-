import { getTicketStatusLabel, type DeliveryNode } from './api.interface';
import { normalizeDebugMode } from './debug-mode';
import {
  debuggingOwnStatus,
  isParallelConstructionDebugging,
  type DebuggingOwnStatus,
} from './debugging-execution';

export type DeliveryNodeKey = 'construction' | 'debugging' | 'acceptance';

export interface DeliveryNodeStatus {
  node: DeliveryNodeKey;
  label: string;
  /** 节点状态码，与整单展示状态同源。 */
  statusCode: string;
  statusLabel: string;
}

/** 后端统一投影后的工单展示状态；页面只读这一个字段，不再自行推导。 */
export interface DeliveryTicketDisplayStatus {
  code: string;
  label: string;
}

export const DELIVERY_NODE_STATUS_LABELS: Record<DeliveryNodeKey, string> = {
  construction: '施工',
  debugging: '调试',
  acceptance: '验收',
};

const ENDED_STATUSES = ['completed', 'closed', 'pending_follow_up', 'pending_settle'];

export interface DeliveryDebuggingSnapshot {
  receiptAt?: string | null;
  customerAt?: string | null;
  reviewRequired?: boolean | null;
  reviewResult?: string | null;
}

export interface DeliveryNodeStatusInput {
  status: string;
  currentNode?: string | null;
  needConstruction?: boolean | null;
  dispatchMode?: string | null;
  constructionExecution?: unknown;
  debugging?: DeliveryDebuggingSnapshot | null;
  debuggingReadiness?: { ready: boolean; status: string } | null;
  acceptanceComplete?: boolean;
  acceptanceRequirement?: string | null;
}

const constructionStatusCode = (status: string): string => {
  if (['completed', 'closed', 'pending_follow_up', 'pending_settle'].includes(status)) return 'completed';
  if (status === 'pending_internal_acceptance') return 'pending_internal_acceptance';
  if (status === 'pending_customer_acceptance') return 'pending_customer_acceptance';
  if (status === 'in_progress') return 'in_progress';
  if (['pending_accept', 'accepted', 'appointed'].includes(status)) return 'pending_construction';
  return status;
};

export function deliveryNodeStatuses(input: DeliveryNodeStatusInput): DeliveryNodeStatus[] {
  const { status, dispatchMode } = input;
  const node = input.currentNode ?? '';
  const cancelled = status === 'cancelled';
  const ended = ENDED_STATUSES.includes(status);
  const needConstruction = !!input.needConstruction;
  const debugMode = normalizeDebugMode(dispatchMode);
  const execution = (input.constructionExecution ?? {}) as { completedAt?: string; submittedAt?: string };
  const parallelDebug = isParallelConstructionDebugging(node, needConstruction, debugMode);

  let constructionCode: string;
  let construction: string;
  if (cancelled) {
    constructionCode = 'cancelled';
    construction = '已作废';
  } else if (!needConstruction) {
    constructionCode = 'skipped';
    construction = '无需施工';
  } else if (ended || execution.completedAt || node === 'debugging' || node === 'acceptance') {
    constructionCode = 'completed';
    construction = '已完成';
  } else if (node === 'construction') {
    constructionCode = constructionStatusCode(status);
    construction = getTicketStatusLabel(status, 'delivery', 'construction');
  } else {
    constructionCode = 'pending_dispatch';
    construction = '待派单';
  }

  let debuggingCode: string;
  let debugging: string;
  if (cancelled) {
    debuggingCode = 'cancelled';
    debugging = '已作废';
  } else if (debugMode === 'none') {
    debuggingCode = 'skipped';
    debugging = '无需调试';
  } else {
    const readiness = node === 'debugging' || parallelDebug ? input.debuggingReadiness ?? null : null;
    const own: DebuggingOwnStatus = debuggingOwnStatus({
      state: input.debugging ?? {},
      readiness,
      currentNode: node,
      status,
    });
    debuggingCode = own;
    debugging = getTicketStatusLabel(own, 'delivery', 'debugging');
  }

  let acceptanceCode: string;
  let acceptance: string;
  if (cancelled) {
    acceptanceCode = 'cancelled';
    acceptance = '已作废';
  } else if (input.acceptanceRequirement === 'none' || input.acceptanceRequirement === '无需验收') {
    acceptanceCode = 'skipped';
    acceptance = '无需验收';
  } else if (ended || input.acceptanceComplete) {
    acceptanceCode = 'completed';
    acceptance = '已完成';
  } else {
    acceptanceCode = 'pending_acceptance';
    acceptance = '待验收';
  }

  return [
    { node: 'construction', label: DELIVERY_NODE_STATUS_LABELS.construction, statusCode: constructionCode, statusLabel: construction },
    { node: 'debugging', label: DELIVERY_NODE_STATUS_LABELS.debugging, statusCode: debuggingCode, statusLabel: debugging },
    { node: 'acceptance', label: DELIVERY_NODE_STATUS_LABELS.acceptance, statusCode: acceptanceCode, statusLabel: acceptance },
  ];
}

/** 整单展示状态：与节点状态共用同一投影结果，取当前活跃节点的状态。 */
export function deliveryTicketDisplayStatus(input: DeliveryNodeStatusInput): DeliveryTicketDisplayStatus {
  const status = input.status;
  if (status === 'cancelled') return { code: 'cancelled', label: '已作废' };
  if (status === 'pending_project') return { code: 'pending_project', label: '待关联项目' };
  if (ENDED_STATUSES.includes(status)) return { code: 'completed', label: '已完成' };
  const rows = deliveryNodeStatuses(input);
  const active = rows.find(item => item.node === input.currentNode && item.statusCode !== 'skipped');
  if (active) return { code: active.statusCode, label: active.statusLabel };
  const fallback = rows.find(item => item.statusCode !== 'skipped' && item.statusCode !== 'cancelled');
  if (fallback) return { code: fallback.statusCode, label: fallback.statusLabel };
  return {
    code: status,
    label: getTicketStatusLabel(status, 'delivery', (input.currentNode ?? null) as DeliveryNode | null),
  };
}

export const SKIPPED_NODE_STATUS_LABELS = ['无需施工', '无需调试', '无需验收'] as const;

export function visibleDeliveryNodeStatuses(list: DeliveryNodeStatus[]): DeliveryNodeStatus[] {
  return list.filter(
    item => !(SKIPPED_NODE_STATUS_LABELS as readonly string[]).includes(item.statusLabel),
  );
}

const DELIVERY_DISPLAY_STATUS_LABELS: Record<string, string> = {
  pending_project: '待关联项目',
  pending_dispatch: '待派单',
  pending_construction: '待施工',
  in_progress: '施工中',
  pending_subsystem: '待关联子系统',
  pending_debug_approval: '待审批及编码回填',
  pending_debugging: '待调试',
  pending_customer_acceptance: '待施工客户评价/待客户评价',
  pending_internal_acceptance: '待审核',
  pending_acceptance: '待验收',
  completed: '已完成',
  cancelled: '已作废',
};

/** 筛选选项文案：指定节点时用该节点的准确文案，未指定节点时用合并文案。 */
export function deliveryDisplayStatusLabel(code: string, node?: DeliveryNodeKey | null): string {
  if (node) return getTicketStatusLabel(code, 'delivery', node as DeliveryNode);
  return DELIVERY_DISPLAY_STATUS_LABELS[code] ?? code;
}

export const DELIVERY_NODE_STATUS_FILTERS: Record<DeliveryNodeKey, readonly string[]> = {
  construction: [
    'pending_dispatch',
    'pending_construction',
    'in_progress',
    'pending_internal_acceptance',
    'pending_customer_acceptance',
    'completed',
    'skipped',
    'cancelled',
  ],
  debugging: [
    'pending_subsystem',
    'pending_debug_approval',
    'pending_debugging',
    'pending_customer_acceptance',
    'pending_internal_acceptance',
    'completed',
    'skipped',
    'cancelled',
  ],
  acceptance: ['pending_acceptance', 'completed', 'skipped', 'cancelled'],
};

const DELIVERY_NODE_SKIPPED_LABELS: Record<DeliveryNodeKey, string> = {
  construction: '无需施工',
  debugging: '无需调试',
  acceptance: '无需验收',
};

export function deliveryNodeStatusFilterOptions(
  node: DeliveryNodeKey,
): { value: string; label: string }[] {
  return DELIVERY_NODE_STATUS_FILTERS[node].map((value) => ({
    value,
    label: value === 'skipped'
      ? DELIVERY_NODE_SKIPPED_LABELS[node]
      : deliveryDisplayStatusLabel(value, node),
  }));
}
