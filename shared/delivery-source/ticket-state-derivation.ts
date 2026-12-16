/**
 * 交付工单 · 工单状态推导视图（基线 §4.7 C1、§4.8.1 泳道4；开发工单 02）
 *
 * 口径：
 * - 工单整体状态 = 当前活跃节点状态的推导视图；存储层 (status, currentNode) 是唯一输入，历史数据零迁移；
 * - 本模块是纯函数：同输入必同输出，无数据库、无网络、无时钟依赖；
 * - 与现状展示函数（getTicketStatusLabel 的临时映射）的兼容口径已锁定在推导表中，页面切换（工单 08/09）
 *   应改为消费本模块，不得再自行拼接状态文案；
 * - 与现状的 1 处有意差异（现状展示的退化输出，推导视图按节点状态机口径修正）：
 *   ① 验收节点 in_progress 现状显示通用文案「进行中」，推导视图修正为「验收办理中」（DELIVERY_NODE_STATE_LABELS 口径）；
 *   其余全部组合与现状展示函数逐字一致（含施工「审核中/施工中」、调试「待调试/待关联子系统/待内部验收」等临时映射）。
 *
 * 口径以基线 §4.8 为准；修改本文件前先改基线。
 */
import {
  DELIVERY_NODE_STATE_LABELS,
  DELIVERY_TASK_NODES,
  type DeliveryTaskNode,
} from './node-states';
import {TICKET_STATUS_LABELS} from './api.interface';

/** 交付工单完成类状态：现有展示口径统一显示「已完成」。 */
export const DELIVERY_COMPLETED_STATUSES = ['completed', 'closed', 'pending_follow_up', 'pending_settle'] as const;

/** 派单相关的历史遗留状态：现有展示口径在各节点分别归入「待施工/待调试」。 */
export const LEGACY_DISPATCH_STATUSES = ['pending_accept', 'accepted', 'appointed'] as const;

/**
 * 存储层 status + currentNode → 节点状态。
 * - key 为存储层 status；value 为 [节点状态键, 展示文案覆盖?]；
 * - 未收录的组合视为「无法定位节点状态」，推导结果退化为顶层标签。
 */
const NODE_STATE_BY_STORED: {
  [N in DeliveryTaskNode]: Record<string, readonly [string, string?]>
} = {
  construction: {
    pending_dispatch: ['pending_dispatch'],
    pending_construction: ['pending_construction'],
    in_progress: ['pending_construction', '施工中'], // 现状口径：施工进行中展示「施工中」，归入待施工的进行态
    pending_internal_acceptance: ['in_review', '待审核'], // 现状口径：施工提交后等待内部审核，展示「待审核」
    pending_customer_acceptance: ['pending_customer_acceptance'],
    done: ['done', '施工完成'],
    completed: ['done', '施工完成'],
    pending_accept: ['pending_construction', '待施工'], // 历史遗留
    accepted: ['pending_construction', '待施工'], // 历史遗留
    appointed: ['pending_construction', '待施工'], // 历史遗留
  },
  debugging: {
    pending_subsystem: ['pending_subsystem', '待关联子系统'],
    pending_debug_approval: ['pending_debug_approval', '待审批及编码回填'],
    pending_dispatch: ['pending_subsystem', '待关联子系统'], // 历史遗留：现状展示口径归入待关联子系统
    pending_debugging: ['pending_debugging'],
    in_progress: ['pending_debugging', '待调试'], // 现状口径：调试执行中展示仍为「待调试」
    pending_customer_acceptance: ['pending_customer_acceptance'],
    pending_internal_acceptance: ['pending_internal_acceptance'],
    pending_acceptance: ['pending_internal_acceptance'], // 历史遗留：现状展示「待内部验收」
    done: ['done', '调试完成'],
    completed: ['done', '调试完成'],
    pending_accept: ['pending_debugging', '待调试'], // 历史遗留
    accepted: ['pending_debugging', '待调试'], // 历史遗留
    appointed: ['pending_debugging', '待调试'], // 历史遗留
  },
  acceptance: {
    pending_acceptance: ['pending_acceptance'],
    in_progress: ['in_progress', '验收办理中'], // 有意差异：现状显示通用文案「进行中」，按节点状态机口径修正
    done: ['done', '验收完成'],
    completed: ['done', '验收完成'],
    // pending_accept/accepted/appointed 在验收节点属脏数据（售后派单状态串入），现状显示「待接单」等通用标签；
    // 有意不收录映射：落兜底保留现状文案与可疑可见性，不洗白为验收状态。
  },
};

/** 推导视图输出。 */
export interface DeliveryTicketDerivedState {
  /** 流程图状态键（含前置态 pending_project）；与存储层 TicketStatus 同名，零迁移。 */
  state: string;
  /** 展示文案；统一取自节点状态标签或流程状态标签，调用方不得二次拼接。 */
  label: string;
  /** 活跃节点的节点状态；工单未进入任务链（前置态/已完成/无法定位）时为 null。 */
  node: { node: DeliveryTaskNode; state: string; label: string } | null;
}

const isTaskNode = (v: string | null | undefined): v is DeliveryTaskNode =>
  (DELIVERY_TASK_NODES as readonly string[]).includes(v ?? '');

/**
 * 由存储层 (status, currentNode) 推导交付工单展示状态。
 * 仅接受交付工单；非交付工单返回 null（售后等类型不走本口径）。
 */
export function deriveDeliveryTicketState(input: {
  status: string;
  currentNode?: string | null;
  ticketType?: string | null;
}): DeliveryTicketDerivedState | null {
  if (input.ticketType != null && input.ticketType !== 'delivery') return null;
  const status = input.status ?? '';

  // 前置态：建单后未进入三条任务链。
  if (status === 'pending_project') {
    return {state: 'pending_project', label: '待关联项目', node: null};
  }
  // 完成类：含售后收尾态在交付侧的既有归并口径。
  if ((DELIVERY_COMPLETED_STATUSES as readonly string[]).includes(status)) {
    return {state: 'completed', label: '已完成', node: null};
  }

  const node = input.currentNode ?? null;
  if (isTaskNode(node)) {
    const hit = NODE_STATE_BY_STORED[node][status];
    const nodeLabelTable = DELIVERY_NODE_STATE_LABELS[node] as Record<string, string>;
    if (hit) {
      const [nodeState, labelOverride] = hit;
      return {
        state: status,
        label: labelOverride ?? nodeLabelTable[nodeState] ?? status,
        node: {node, state: nodeState, label: labelOverride ?? nodeLabelTable[nodeState] ?? status},
      };
    }
  }

  // 兜底：无法定位节点状态（无节点/未知组合）时按流程状态标签表输出，不造值。
  return {state: status, label: TICKET_STATUS_LABELS[status as keyof typeof TICKET_STATUS_LABELS] ?? status, node: null};
}
