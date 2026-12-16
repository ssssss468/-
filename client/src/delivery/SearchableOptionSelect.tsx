import { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Button } from '@client/src/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '@client/src/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@client/src/components/ui/popover';

interface SearchableOptionSelectProps {
  value: string;
  options: { id: string; name: string }[];
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
  emptyText?: string;
  disabled?: boolean;
}

export function SearchableOptionSelect({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = '请选择',
  emptyText = '没有匹配人员',
  disabled = false,
}: SearchableOptionSelectProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find(option => option.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={ariaLabel}
          aria-expanded={open}
          className="h-9 w-full justify-between truncate font-normal"
          disabled={disabled}
        >
          <span className="truncate">{selected?.name || placeholder}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
        <Command>
          <CommandInput aria-label={'搜索' + ariaLabel} placeholder="输入姓名搜索" />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            {options.map(option => (
              <CommandItem
                key={option.id}
                value={option.id + ' ' + option.name}
                onSelect={() => {
                  onChange(option.id);
                  setOpen(false);
                }}
              >
                <span className="truncate">{option.name}</span>
                <Check className={selected?.id === option.id ? 'ml-auto h-4 w-4 text-primary' : 'ml-auto h-4 w-4 opacity-0'} />
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
