import { useRef, useState } from 'react';
import type { ArrivalHistory, CorrectArrival } from '@shared/delivery-source/arrival-time';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@client/src/delivery/legacy/components/ui/dialog';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { formatDateTime } from '../tickets/format';

interface Props {
  recordedAt: string;
  history?: ArrivalHistory;
  address?: string;
  visitIndex?: number;
  revision: number;
  disabled?: boolean;
  correct?: (body: CorrectArrival) => Promise<unknown>;
}

export function ArrivalRecord({ recordedAt, history, address, visitIndex, revision, disabled, correct }: Props) {
  const effective = history?.at(-1)?.arrivalAt ?? recordedAt;
  const localTime = formatDateTime(effective).replace(' ', 'T');
  const label = visitIndex === undefined ? '到场时间' : '第 ' + (visitIndex + 1) + ' 次到场时间';
  const [selection, setSelection] = useState<{ value: string; revision: number }>();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);

  const applySelection = async () => {
    if (!selection || !correct || pending.current || disabled) return;
    if (selection.revision !== revision) {
      setError('记录已更新，请取消后重新核对');
      return;
    }
    if (selection.value === localTime) return setSelection(undefined);
    const date = new Date(selection.value);
    if (!Number.isFinite(date.getTime())) return setError('请选择有效日期和时间');
    pending.current = true;
    setSaving(true);
    try {
      await correct({ action: 'correctArrival', recordedAt, revision, visitIndex: visitIndex ?? 0, arrivalAt: date.toISOString() });
      setSelection(undefined);
    } catch (cause) {
      setError(getErrorMessage(cause, '未能确认更正结果，请刷新核对后重试'));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  };

  return <div className="space-y-2 break-words text-sm">
    <p className="text-muted-foreground">{label}{history?.length ? ' · 已修改' : ''}</p>
    {correct ? <Button type="button" variant="outline" className="w-full justify-between" disabled={disabled || saving}
      onClick={() => { setError(''); setSelection({ value: localTime, revision }); }}>
      <span>{formatDateTime(effective)}</span><span>修改</span>
    </Button> : <p>{formatDateTime(effective)}</p>}
    <p>{address || '未记录地址'}</p>
    {!!history?.length && <details>
      <summary className="cursor-pointer">原始签到 {formatDateTime(recordedAt)} · 修改历史（{history.length}）</summary>
      <ol>{history.map((entry, i) => <li key={i} className="border-t py-2">
        <p>{formatDateTime(entry.previous)} → {formatDateTime(entry.arrivalAt)}</p>
        <p className="text-muted-foreground">操作人 {entry.operatorId} · {formatDateTime(entry.changedAt)}</p>
      </li>)}</ol>
    </details>}
    {correct && selection && <Dialog open onOpenChange={open => { if (!open && !pending.current) setSelection(undefined); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>修改{label}</DialogTitle>
          <DialogDescription>原始签到 {formatDateTime(recordedAt)} 将保留。确认时间后自动保存。</DialogDescription>
        </DialogHeader>
        <Input aria-label={label} type="datetime-local" value={selection.value} disabled={saving}
          onChange={e => { setError(''); setSelection({ ...selection, value: e.target.value }); }} />
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={saving} onClick={() => setSelection(undefined)}>取消</Button>
          <Button type="button" disabled={disabled || saving || !selection.value} onClick={() => void applySelection()}>
            {saving ? '保存中…' : '确定'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>}
  </div>;
}
