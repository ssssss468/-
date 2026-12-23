import { type ReactNode, useState } from 'react';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const twoDigits = (value: number): string => String(value).padStart(2, '0');

export const toDateTimeLocalValue = (value?: string | null): string => {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};

function TimePart({ label, count, value, change }: {
  label: string;
  count: number;
  value: string;
  change: (part: string) => void;
}) {
  return (
    <select
      aria-label={label}
      className="h-10 w-20 rounded-md border bg-background px-2 text-center text-base tabular-nums"
      value={value}
      onChange={(event) => change(event.target.value)}
    >
      <option disabled value="">{label}</option>
      {Array.from({ length: count }, (_, n) => (
        <option key={n}>{twoDigits(n)}</option>
      ))}
    </select>
  );
}

interface DateTimePickerDialogProps {
  title: string;
  description?: string;
  initialValue?: string | null;
  busy?: boolean;
  error?: string;
  confirmLabel?: string;
  busyLabel?: string;
  cancelLabel?: string;
  onCancel: () => void;
  onConfirm: (value: string) => void;
  children?: ReactNode;
}

export function DateTimePickerDialog({
  title,
  description,
  initialValue,
  busy = false,
  error,
  confirmLabel = '确定',
  busyLabel = '保存中…',
  cancelLabel = '取消',
  onCancel,
  onConfirm,
  children,
}: DateTimePickerDialogProps) {
  const initial = toDateTimeLocalValue(initialValue);
  const initialDay = initial ? new Date(initial) : new Date();
  const [day, setDay] = useState(initialDay);
  const [hour, setHour] = useState(initial ? twoDigits(initialDay.getHours()) : '');
  const [minute, setMinute] = useState(initial ? twoDigits(initialDay.getMinutes()) : '');
  const local = format(day, 'yyyy-MM-dd') + 'T' + hour + ':' + minute;
  const time = new Date(local);
  const valid = hour !== '' && minute !== ''
    && Number.isFinite(time.getTime())
    && format(time, "yyyy-MM-dd'T'HH:mm") === local;

  return (
    <DialogContent
      className="max-h-[95dvh] max-w-sm gap-3 overflow-y-auto p-4"
      showCloseButton={false}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description && <DialogDescription>{description}</DialogDescription>}
      </DialogHeader>
      <Calendar
        mode="single"
        required
        locale={zhCN}
        defaultMonth={day}
        selected={day}
        onSelect={setDay}
        className="mx-auto p-0 [--cell-size:clamp(2rem,10vw,2.5rem)]"
        classNames={{ week: 'mt-1 flex w-full' }}
      />
      <div className="flex items-center justify-between gap-3">
        <span className="shrink-0 whitespace-nowrap text-sm font-medium tabular-nums">
          {format(day, 'M月d日')}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          <TimePart label="小时" count={24} value={hour} change={setHour} />
          <span aria-hidden="true">:</span>
          <TimePart label="分钟" count={60} value={minute} change={setMinute} />
        </div>
      </div>
      {children}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-3">
        <Button type="button" className="min-h-11 flex-1" variant="outline"
          disabled={busy} onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button type="button" className="min-h-11 flex-1" disabled={!valid || busy}
          onClick={() => onConfirm(local)}>
          {busy ? busyLabel : confirmLabel}
        </Button>
      </div>
    </DialogContent>
  );
}
