import { useRef, useState } from 'react';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { CalendarClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';

type Snapshot = { appointmentAt: string | null; revision: number };
type Command = { action: 'appointment'; appointmentAt: string; revision: number };
type Props = Snapshot & {
  lockedReason: string;
  busy: boolean;
  next: string;
  onNext: () => void;
  save: (command: Command) => Promise<Snapshot>;
  read: () => Promise<Snapshot>;
};
type Attempt = {
  command: Command;
  phase: 'saving' | 'checking' | 'unknown' | 'failed' | 'conflict';
  message: string;
};

const display = (iso: string) => format(new Date(iso), 'yyyy年M月d日 HH:mm');
const twoDigits = (value: number) => String(value).padStart(2, '0');

function TimePart({ label, count, value, change }: {
  label: string; count: number; value: string; change: (part: string) => void;
}) {
  return (
    <select aria-label={label} className="h-11 flex-1 rounded-md border bg-background px-3 text-center text-base"
      value={value} onChange={event => change(event.target.value)}>
      <option disabled value="">{label}</option>
      {Array.from({ length: count }, (_, n) => <option key={n}>{twoDigits(n)}</option>)}
    </select>
  );
}

// Only confirming the complete selection may write. Focus, wheel and calendar events are local.
function AppointmentPicker({ appointmentAt, revision, onConfirm, onCancel }: Snapshot & {
  onConfirm: (command: Command) => void;
  onCancel: () => void;
}) {
  const [base] = useState(revision);
  const [day, setDay] = useState(() => appointmentAt ? new Date(appointmentAt) : new Date());
  const [hour, setHour] = useState(() => appointmentAt ? twoDigits(day.getHours()) : '');
  const [minute, setMinute] = useState(() => appointmentAt ? twoDigits(day.getMinutes()) : '');
  const local = format(day, 'yyyy-MM-dd') + 'T' + hour + ':' + minute;
  const time = new Date(local);
  const valid = hour !== '' && minute !== '' && Number.isFinite(time.getTime())
    && format(time, "yyyy-MM-dd'T'HH:mm") === local;
  return (
    <DialogContent className="max-h-[95dvh] max-w-sm gap-3 overflow-y-auto p-4" showCloseButton={false}>
      <DialogHeader>
        <DialogTitle>预约上门时间</DialogTitle>
        <DialogDescription>选好日期和时间，点「确定」即自动保存。</DialogDescription>
      </DialogHeader>
      <Calendar mode="single" required locale={zhCN} defaultMonth={day} selected={day} onSelect={setDay}
        className="mx-auto p-0 [--cell-size:clamp(2rem,10vw,2.5rem)]" classNames={{ week: 'mt-1 flex w-full' }} />
      <div className="flex items-center gap-2">
        <span className="text-sm">{format(day, 'M月d日')}</span>
        <TimePart label="小时" count={24} value={hour} change={setHour} />
        <span>:</span>
        <TimePart label="分钟" count={60} value={minute} change={setMinute} />
      </div>
      <div className="flex gap-3">
        <Button type="button" className="min-h-11 flex-1" variant="outline" onClick={onCancel}>取消</Button>
        <Button type="button" className="min-h-11 flex-1" disabled={!valid}
          onClick={() => onConfirm({ action: 'appointment', appointmentAt: time.toISOString(), revision: base })}>
          确定
        </Button>
      </div>
    </DialogContent>
  );
}

export default function AppointmentStep({ appointmentAt, revision, lockedReason, busy, next, onNext, save, read }: Props) {
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState<Attempt>();
  const running = useRef(false);
  const pending = busy || attempt?.phase === 'saving' || attempt?.phase === 'checking';

  async function submit(command: Command, checkOnly = false) {
    setOpen(false);
    if (running.current || lockedReason || busy) return;
    if (!checkOnly && appointmentAt && display(appointmentAt) === display(command.appointmentAt)) {
      setAttempt(undefined);
      return;
    }
    // Do not enqueue React Query mutations while offline. Resume only after an explicit retry.
    if (!navigator.onLine) {
      setAttempt({ command, phase: checkOnly ? 'unknown' : 'failed', message: checkOnly
        ? '网络未连接，请联网后核对保存结果。' : '网络未连接，预约未保存，请联网后重试。' });
      return;
    }
    running.current = true;
    let reason = '预约未保存，请重试。';
    try {
      let latest: Snapshot | undefined;
      if (!checkOnly && command.revision === revision) {
        setAttempt({ command, phase: 'saving', message: '正在保存预约…' });
        try {
          latest = await save(command);
        } catch (error) {
          reason = getErrorMessage(error, reason);
        }
      }
      // A response can be lost after the server commits. Read back before offering a retry.
      if (!latest) {
        setAttempt({ command, phase: 'checking', message: '正在核对预约结果…' });
        try {
          if (!navigator.onLine) throw new Error('网络未连接');
          latest = await read();
        } catch {
          setAttempt({ command, phase: 'unknown', message: '暂时无法确认保存结果，请联网后核对。' });
          return;
        }
      }
      if (latest.appointmentAt && display(latest.appointmentAt) === display(command.appointmentAt)) {
        setAttempt(undefined);
      } else if (latest.revision !== command.revision) {
        setAttempt({ command, phase: 'conflict', message: '工单已更新，请核对最新时间后重新选择。' });
      } else {
        setAttempt({ command, phase: 'failed', message: reason });
      }
    } finally {
      running.current = false;
    }
  }

  const text = appointmentAt ? display(appointmentAt) : '选择日期和时间';
  return (
    <section aria-label="预约上门时间" className="space-y-3">
      <p className="text-sm font-medium">预约上门时间</p>
      {lockedReason ? <><p>{appointmentAt ? text : '尚未预约'}</p>
        <p className="text-sm text-muted-foreground">{lockedReason}</p></> : <>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button type="button" variant="outline" disabled={pending || attempt?.phase === 'unknown'}
              className="min-h-14 w-full justify-start whitespace-normal px-3 text-left">
              <CalendarClock aria-hidden="true" className="shrink-0 text-primary" />
              <span className="flex-1">{text}</span>
              <span className="text-primary">{appointmentAt ? '修改' : '选择'}</span>
            </Button>
          </DialogTrigger>
          {open && <AppointmentPicker appointmentAt={appointmentAt} revision={revision}
            onCancel={() => setOpen(false)} onConfirm={command => void submit(command)} />}
        </Dialog>
        <div role="status" className="space-y-2 text-sm">
          {attempt ? <>
            {appointmentAt && <p>上方显示已确认的预约时间。</p>}
            <p className={pending ? 'text-muted-foreground' : 'text-destructive'}>{attempt.message}</p>
            <p>本次选择：{display(attempt.command.appointmentAt)}</p>
            {(attempt.phase === 'failed' || attempt.phase === 'unknown') &&
              <Button type="button" variant="outline" disabled={pending}
                onClick={() => void submit(attempt.command, attempt.phase === 'unknown')}>
                {attempt.phase === 'unknown' ? '核对保存结果' : '重试保存'}
              </Button>}
          </> : appointmentAt ? <p className="text-emerald-700">预约已保存</p> :
            <p className="text-muted-foreground">选定后自动保存，可再次点击时间修改。</p>}
        </div>
        {appointmentAt && !attempt && <Button type="button" className="min-h-11 w-full" disabled={pending} onClick={onNext}>{next}</Button>}
      </>}
    </section>
  );
}
