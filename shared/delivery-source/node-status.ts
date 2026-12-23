import { getTicketStatusLabel } from './api.interface';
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
  statusLabel: string;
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
}

export function deliveryNodeStatuses(input: DeliveryNodeStatusInput): DeliveryNodeStatus[] {
  const { status, dispatchMode } = input;
  const node = input.currentNode ?? '';
  const cancelled = status === 'cancelled';
  const ended = ENDED_STATUSES.includes(status);
  const needConstruction = !!input.needConstruction;
  const debugMode = normalizeDebugMode(dispatchMode);
  const execution = (input.constructionExecution ?? {}) as { completedAt?: string; submittedAt?: string };
  const parallelDebug = isParallelConstructionDebugging(node, needConstruction, debugMode);

  let construction: string;
  if (cancelled) construction = '已取消';
  else if (!needConstruction) construction = '无需施工';
  else if (ended || execution.completedAt || node === 'debugging' || node === 'acceptance') construction = '已完成';
  else if (node === 'construction') construction = getTicketStatusLabel(status, 'delivery', 'construction');
  else construction = '待派单';

  let debugging: string;
  if (cancelled) debugging = '已取消';
  else if (debugMode === 'none') debugging = '无需调试';
  else {
    const readiness = node === 'debugging' || parallelDebug ? input.debuggingReadiness ?? null : null;
    const own: DebuggingOwnStatus = debuggingOwnStatus({
      state: input.debugging ?? {},
      readiness,
      currentNode: node,
      status,
    });
    debugging = getTicketStatusLabel(own, 'delivery', 'debugging');
  }

  let acceptance: string;
  if (cancelled) acceptance = '已取消';
  else if (ended || input.acceptanceComplete) acceptance = '已完成';
  else acceptance = '待验收';

  return [
    { node: 'construction', label: DELIVERY_NODE_STATUS_LABELS.construction, statusLabel: construction },
    { node: 'debugging', label: DELIVERY_NODE_STATUS_LABELS.debugging, statusLabel: debugging },
    { node: 'acceptance', label: DELIVERY_NODE_STATUS_LABELS.acceptance, statusLabel: acceptance },
  ];
}
