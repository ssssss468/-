export default function TaskBoundary({purpose}:{purpose?:string}) {
  return <p data-task-boundary>{purpose||'执行资料边界'}</p>;
}
