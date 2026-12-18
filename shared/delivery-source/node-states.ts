/**
 * 交付工单 · 逻辑层节点状态机口径（基线 §4.7 C1 裁决、§4.8.1 泳道4）
 *
 * 本文件只定义「状态集合 + 合法流转」，不做推导、不读存储层：
 * - 工单状态推导函数见后续工单（基于本文件）；
 * - 存储层 status/currentNode 保持现有契约，pending_* 与流程图状态一一对应，历史数据零迁移。
 *
 * 口径以基线 §4.8 为准；修改本文件前先改基线。
 */
import type { DeliveryNode } from './api.interface';

// ==================== 流程图状态（工单整体视角） ====================

/** 流程图状态口径；键名与存储层 TicketStatus 同名，便于零迁移映射。 */
export const DELIVERY_FLOW_STATE_LABELS = {
  pending_project: '待关联项目',
  pending_subsystem: '待关联子系统',
  pending_debug_approval: '待审批及编码回填',
  pending_dispatch: '待派单',
  pending_construction: '待施工',
  pending_debugging: '待调试',
  pending_customer_acceptance: '待客户验收',
  pending_internal_acceptance: '待内部验收',
  pending_acceptance: '待验收',
  completed: '已完成',
} as const;

export type DeliveryFlowState = keyof typeof DELIVERY_FLOW_STATE_LABELS;

/** C1 裁决的流程图 8 状态。待关联项目是建单后的前置状态，先于三条任务状态机，不计入 8 状态。 */
export const DELIVERY_FLOWCHART_STATES: readonly DeliveryFlowState[] = [
  'pending_subsystem',
  'pending_debug_approval',
  'pending_dispatch',
  'pending_construction',
  'pending_debugging',
  'pending_customer_acceptance',
  'pending_internal_acceptance',
  'pending_acceptance',
  'completed',
];

/** 三条任务状态机所属节点，按工单推进顺序排列。 */
export const DELIVERY_TASK_NODES = ['construction', 'debugging', 'acceptance'] as const;
export type DeliveryTaskNode = (typeof DELIVERY_TASK_NODES)[number];

// ==================== 节点状态集合 ====================

/** 各节点状态机的状态集合；每个标签在全项目内唯一。 */
export const DELIVERY_NODE_STATE_LABELS = {
  construction: {
    pending_dispatch: '待派单',
    pending_construction: '待施工',
    in_review: '审核中',
    pending_customer_acceptance: '待施工客户评价',
    done: '施工完成',
  },
  debugging: {
    pending_subsystem: '待关联子系统',
    pending_debug_approval: '待审批及编码回填',
    pending_debugging: '待调试',
    in_progress: '调试执行中',
    pending_customer_acceptance: '待客户验收',
    pending_internal_acceptance: '待内部验收',
    done: '调试完成',
  },
  acceptance: {
    pending_acceptance: '待验收',
    in_progress: '验收办理中',
    done: '验收完成',
  },
} as const;

export type DeliveryNodeState<N extends DeliveryTaskNode> = keyof (typeof DELIVERY_NODE_STATE_LABELS)[N];

/** 各节点的完成态（终态）名称。 */
export const DELIVERY_NODE_DONE_STATE: Record<DeliveryTaskNode, 'done'> = {
  construction: 'done',
  debugging: 'done',
  acceptance: 'done',
};

/** 各节点整条跳过的条件；满足时节点不进入任何状态，直接视为完成。 */
export const DELIVERY_NODE_SKIP_WHEN: Record<DeliveryTaskNode, string> = {
  construction: '合同三项要求中「需施工」为否',
  debugging: '合同三项要求中「需调试」为否',
  acceptance: '验收要求不是「线下验收-客户模板」时无独立验收节点（线上由助理组办结、线下我方并入最后节点评价二维码）',
};

// ==================== 合法流转 ====================

export type DeliveryNodeAction =
  | 'save' // 暂存：不改变状态
  | 'dispatch' // 派单确认
  | 'link_subsystem' // 关联子系统
  | 'approval_backfilled'
  | 'start' // 开始执行/办理
  | 'submit' // 提交审核
  | 'approve' // 审核通过
  | 'reject' // 审核不通过（打回）
  | 'customer_receipt' // 客户验收回执
  | 'customer_rate' // 客户评价
  | 'complete'; // 办理完成

export interface DeliveryNodeTransition<N extends DeliveryTaskNode> {
  from: DeliveryNodeState<N>;
  action: DeliveryNodeAction;
  to: DeliveryNodeState<N>;
  /** 分支成立条件；缺省表示无条件。 */
  when?: string;
}

const constructionTransitions: readonly DeliveryNodeTransition<'construction'>[] = [
  { from: 'pending_dispatch', action: 'dispatch', to: 'pending_construction' },
  { from: 'pending_construction', action: 'save', to: 'pending_construction' },
  { from: 'pending_construction', action: 'submit', to: 'in_review' },
  { from: 'in_review', action: 'approve', to: 'pending_customer_acceptance' },
  { from: 'in_review', action: 'reject', to: 'pending_construction' },
  { from: 'pending_customer_acceptance', action: 'customer_rate', to: 'done' },
  { from: 'pending_customer_acceptance', action: 'reject', to: 'pending_construction', when: '审核更正为退回且客户尚未确认' },
];

const debuggingTransitions: readonly DeliveryNodeTransition<'debugging'>[] = [
  { from: 'pending_subsystem', action: 'link_subsystem', to: 'pending_debug_approval' },
  { from: 'pending_subsystem', action: 'link_subsystem', to: 'pending_debugging', when: '关联目标审批通过且正式ParkCode均已回填' },
  { from: 'pending_debug_approval', action: 'save', to: 'pending_debug_approval' },
  { from: 'pending_debug_approval', action: 'approval_backfilled', to: 'pending_debugging', when: '原前置完成且所有关联目标均就绪' },
  { from: 'pending_debugging', action: 'save', to: 'pending_debugging' },
  { from: 'pending_debugging', action: 'start', to: 'in_progress' },
  { from: 'in_progress', action: 'save', to: 'in_progress' },
  { from: 'in_progress', action: 'customer_receipt', to: 'pending_customer_acceptance' },
  { from: 'pending_customer_acceptance', action: 'customer_rate', to: 'pending_internal_acceptance' },
  { from: 'pending_internal_acceptance', action: 'approve', to: 'done' },
  { from: 'pending_internal_acceptance', action: 'reject', to: 'pending_debugging' },
];

const acceptanceTransitions: readonly DeliveryNodeTransition<'acceptance'>[] = [
  { from: 'pending_acceptance', action: 'start', to: 'in_progress' },
  { from: 'in_progress', action: 'save', to: 'in_progress' },
  { from: 'in_progress', action: 'complete', to: 'done' },
];

export const DELIVERY_NODE_TRANSITIONS: {
  [N in DeliveryTaskNode]: readonly DeliveryNodeTransition<N>[];
} = {
  construction: constructionTransitions,
  debugging: debuggingTransitions,
  acceptance: acceptanceTransitions,
};

/** 打回后回到的重做状态。 */
export const DELIVERY_NODE_REWORK_STATE: {
  [N in DeliveryTaskNode]: DeliveryNodeState<N>;
} = {
  construction: 'pending_construction',
  debugging: 'pending_debugging',
  acceptance: 'pending_acceptance',
};

// ==================== 查询函数 ====================

/** 判断某节点状态下某动作是否合法（不看分支条件，分支条件由调用方结合业务数据判断）。 */
export const canTransition = <N extends DeliveryTaskNode>(
  node: N,
  from: DeliveryNodeState<N>,
  action: DeliveryNodeAction,
): boolean =>
  (DELIVERY_NODE_TRANSITIONS[node] as readonly DeliveryNodeTransition<N>[]).some(
    (t) => t.from === from && t.action === action,
  );

/** 节点是否处于完成态。 */
export const isNodeDone = <N extends DeliveryTaskNode>(node: N, state: DeliveryNodeState<N>): boolean =>
  state === DELIVERY_NODE_DONE_STATE[node];

/** 节点是否处于等待审核的状态。 */
export const isNodeInReview = <N extends DeliveryTaskNode>(node: N, state: DeliveryNodeState<N>): boolean =>
  node === 'construction' ? state === 'in_review' : node === 'debugging' && state === 'pending_internal_acceptance';

/**
 * 节点状态对应的存储层 status 提示（仅收录无歧义项）。
 * 有歧义的节点状态（如施工「审核中」同时对应 pending_internal_acceptance 与展示「待审核」）
 * 不在此表内，由推导函数工单结合 currentNode 判定，禁止在此猜测。
 */
export const DELIVERY_NODE_STORED_STATUS_HINT: Partial<
  Record<DeliveryTaskNode, Partial<Record<string, string>>>
> = {
  construction: {
    pending_dispatch: 'pending_dispatch',
    pending_construction: 'pending_construction',
    pending_customer_acceptance: 'pending_customer_acceptance',
  },
  debugging: {
    pending_subsystem: 'pending_subsystem',
    pending_debug_approval: 'pending_debug_approval',
    pending_debugging: 'pending_debugging',
    pending_customer_acceptance: 'pending_customer_acceptance',
    pending_internal_acceptance: 'pending_internal_acceptance',
  },
  acceptance: {
    pending_acceptance: 'pending_acceptance',
  },
};

/** 供派生类型使用：保证 DeliveryTaskNode 是 DeliveryNode 的子集。 */
const _nodeTypeGuard: readonly DeliveryNode[] = DELIVERY_TASK_NODES;
void _nodeTypeGuard;
