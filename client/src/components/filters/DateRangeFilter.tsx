import { CalendarDays } from 'lucide-react';
import dayjs from 'dayjs';
import { zhCN } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
interface Props {
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
  label?: string;
}
export default function DateRangeFilter({ start, end, onChange, label = '创建时间' }: Props) {
  const selected = start
    ? { from: dayjs(start).toDate(), to: end ? dayjs(end).toDate() : undefined }
    : undefined;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="h-9 w-full justify-between px-3 font-normal"
          aria-label={label}
        >
          <span className={start ? 'truncate' : 'text-muted-foreground'}>
            {start ? `${start} 至 ${end || ''}` : ''}
          </span>
          <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="end">
        <Calendar
          mode="range"
          locale={zhCN}
          selected={selected}
          defaultMonth={selected?.from}
          onSelect={(range) =>
            onChange(
              range?.from ? dayjs(range.from).format('YYYY-MM-DD') : '',
              range?.to ? dayjs(range.to).format('YYYY-MM-DD') : '',
            )
          }
        />
        <div className="border-t p-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full"
            onClick={() => onChange('', '')}
          >
            清除日期
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
