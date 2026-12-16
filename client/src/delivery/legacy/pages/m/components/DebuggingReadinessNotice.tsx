import type { DebuggingReadiness } from '@shared/delivery-source/debugging-readiness';
import { Button } from '@client/src/delivery/legacy/components/ui/button';

export function DebuggingReadinessNotice({ readiness, busy, refresh }: {
  readiness?: DebuggingReadiness;
  busy?: boolean;
  refresh: () => void;
}) {
  const reasons = readiness?.reasons.filter(reason => reason.trim()) ?? [];
  return <section role="status" aria-label="调试准备条件" className="space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
    <p className="font-medium">等待审批通过及正式ParkCode回填</p>
    <p>所有关联子系统审批通过、正式编码回填成功且施工等前置完成后，任务才进入待调试。</p>
    {reasons.length > 0 && <ul className="list-disc space-y-1 pl-5">{reasons.map((reason, index) => <li key={index}>{reason}</li>)}</ul>}
    <p>可先填写、上传和暂存调试资料，并处理预约及子系统关联。准备条件满足后可出发、签到并正式完成任务。</p>
    <Button variant="outline" disabled={busy} onClick={refresh}>刷新准备状态</Button>
  </section>;
}
