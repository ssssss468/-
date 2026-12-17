/** Shared by assist entry points and the notification outbox. */
export function assistBlockedReason(row: {
  ticketType?: string;
  dispatchMode?: string | null;
  currentNode?: string | null;
  status: string;
}): string {
  if (row.ticketType !== 'delivery') return '仅交付工单支持指派协助调试服务商';
  const terminal = { completed: '已完成', closed: '已关闭', cancelled: '已取消' }[row.status];
  if (terminal) return `工单${terminal}，不能指派协助调试服务商`;
  if (row.dispatchMode === 'none') return '本工单无需调试，不能指派协助调试服务商';
  if (['pending_project', 'pending_dispatch'].includes(row.status)) return '';
  if (['construction', 'debugging'].includes(row.currentNode ?? '')) return '';
  if (row.currentNode === 'acceptance') return '当前处于验收节点，不能指派协助调试服务商';
  return '当前未处于施工或调试节点，不能指派协助调试服务商';
}
