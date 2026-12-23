import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { addDays, format, isValid, startOfDay } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const twoDigits = (value: number): string => String(value).padStart(2, '0');
const WHEEL_ITEM_HEIGHT = 44;

type WheelOption = { value: string; label: string };

const HOUR_OPTIONS: WheelOption[] = Array.from({ length: 24 }, (_, n) => ({
  value: twoDigits(n),
  label: twoDigits(n),
}));
const MINUTE_OPTIONS: WheelOption[] = Array.from({ length: 60 }, (_, n) => ({
  value: twoDigits(n),
  label: twoDigits(n),
}));

function buildDateOptions(initial: string): WheelOption[] {
  const now = new Date();
  const initialDay = initial ? new Date(initial) : now;
  const today = startOfDay(now);
  let from = addDays(today, -30);
  let to = addDays(today, 730);
  if (isValid(initialDay) && (initialDay < from || initialDay > to)) {
    from = addDays(startOfDay(initialDay), -30);
    to = addDays(startOfDay(initialDay), 365);
  }
  const options: WheelOption[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    options.push({
      value: format(day, 'yyyy-MM-dd'),
      label: format(day, 'M月d日 EEE', { locale: zhCN }),
    });
  }
  return options;
}

function WheelColumn({ label, options, value, onChange, align = 'center' }: {
  label: string;
  options: WheelOption[];
  value: string;
  onChange: (value: string) => void;
  align?: 'left' | 'center';
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const initialIndex = useRef(Math.max(0, options.findIndex(option => option.value === value)));

  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = initialIndex.current * WHEEL_ITEM_HEIGHT;
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const select = (index: number, behavior: ScrollBehavior = 'smooth') => {
    const target = Math.min(options.length - 1, Math.max(0, index));
    const option = options[target];
    if (!option) return;
    onChange(option.value);
    scrollRef.current?.scrollTo({ top: target * WHEEL_ITEM_HEIGHT, behavior });
  };

  const handleScroll = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (!el) return;
      const index = Math.min(options.length - 1, Math.max(0, Math.round(el.scrollTop / WHEEL_ITEM_HEIGHT)));
      const next = options[index];
      if (next && next.value !== value) onChange(next.value);
    });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const current = Math.max(0, options.findIndex(option => option.value === value));
    select(current + (event.key === 'ArrowDown' ? 1 : -1));
  };

  return (
    <div className={cn('min-w-0', align === 'left' ? 'flex-1' : 'w-16 shrink-0')}>
      <div
        ref={scrollRef}
        role="listbox"
        aria-label={label}
        tabIndex={0}
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        className="h-[220px] snap-y snap-mandatory overflow-y-auto overscroll-contain py-[88px] outline-none [scrollbar-width:none] focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-scrollbar]:hidden"
      >
        {options.map((option, index) => (
          <button
            key={option.value}
            type="button"
            role="option"
            aria-selected={option.value === value}
            tabIndex={-1}
            onClick={() => select(index)}
            className={cn(
              'flex h-11 w-full snap-center items-center whitespace-nowrap px-1 tabular-nums transition-colors',
              align === 'left' ? 'justify-start text-left' : 'justify-center text-center',
              option.value === value
                ? 'text-lg font-medium text-foreground'
                : 'text-base text-muted-foreground',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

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
  picker?: 'calendar' | 'wheel';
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
  picker = 'calendar',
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
  const dateOptions = useMemo(() => buildDateOptions(initial), [initial]);
  const [day, setDay] = useState(format(initialDay, 'yyyy-MM-dd'));
  const [hour, setHour] = useState(twoDigits(initialDay.getHours()));
  const [minute, setMinute] = useState(twoDigits(initialDay.getMinutes()));
  const local = day + 'T' + hour + ':' + minute;
  const time = new Date(local);
  const valid = Number.isFinite(time.getTime())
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
      {picker === 'wheel' ? (
        <div className="relative mx-auto w-full max-w-xs select-none">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 z-10 h-11 -translate-y-1/2 border-y border-border/70"
          />
          <div className="flex items-stretch">
            <WheelColumn label="日期" options={dateOptions} value={day} onChange={setDay} align="left" />
            <WheelColumn label="小时" options={HOUR_OPTIONS} value={hour} onChange={setHour} />
            <WheelColumn label="分钟" options={MINUTE_OPTIONS} value={minute} onChange={setMinute} />
          </div>
        </div>
      ) : (
        <>
          <Calendar
            mode="single"
            required
            locale={zhCN}
            defaultMonth={initialDay}
            selected={initialDay}
            onSelect={value => value && setDay(format(value, 'yyyy-MM-dd'))}
            className="mx-auto p-0 [--cell-size:clamp(2rem,10vw,2.5rem)]"
            classNames={{ week: 'mt-1 flex w-full' }}
          />
          <div className="flex items-center justify-between gap-3">
            <span className="shrink-0 whitespace-nowrap text-sm font-medium tabular-nums">
              {format(new Date(day), 'M月d日')}
            </span>
            <div className="flex shrink-0 items-center gap-2">
              <TimePart label="小时" count={24} value={hour} change={setHour} />
              <span aria-hidden="true">:</span>
              <TimePart label="分钟" count={60} value={minute} change={setMinute} />
            </div>
          </div>
        </>
      )}
      {children}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-3">
        <Button type="button" className="min-h-11 flex-1" variant="outline"
          disabled={busy} onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button type="button" className="min-h-11 flex-1" disabled={!valid || busy}
          onClick={() => onConfirm(local)}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {busy ? busyLabel : confirmLabel}
        </Button>
      </div>
    </DialogContent>
  );
}
