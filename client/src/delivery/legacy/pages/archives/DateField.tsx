import dayjs from 'dayjs';
import { CalendarIcon } from 'lucide-react';

import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Calendar } from '@client/src/delivery/legacy/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@client/src/delivery/legacy/components/ui/popover';

interface DateFieldProps {
  value?: string;
  placeholder: string;
  onChange: (value: string | undefined) => void;
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

export const DateField = ({
  value,
  placeholder,
  onChange,
  id,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
}: DateFieldProps) => (
  <Popover>
    <PopoverTrigger asChild>
      <Button
        id={id}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        variant="outline"
        className="w-full justify-start font-normal"
      >
        <CalendarIcon className="size-4" />
        {value ? value : placeholder}
      </Button>
    </PopoverTrigger>
    <PopoverContent className="w-auto p-0" align="start">
      <Calendar
        mode="single"
        selected={value ? dayjs(value).toDate() : undefined}
        onSelect={(date?: Date) =>
          onChange(date ? dayjs(date).format('YYYY-MM-DD') : undefined)
        }
      />
    </PopoverContent>
  </Popover>
);
