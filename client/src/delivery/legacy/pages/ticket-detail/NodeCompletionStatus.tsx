/** Completion is derived from persisted execution facts, independently of selection. */
export function NodeCompletionStatus({ complete }: { complete: boolean }) {
  return <span className={'node-completion text-xs font-normal ' + (complete ? 'text-emerald-700' : 'text-muted-foreground')}>
    {complete ? '已完成' : '未完成'}
  </span>;
}
