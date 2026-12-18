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

interface SearchableOptionSelectOption {
  id: string;
  name: string;
  unavailableReason?: string;
}

interface SearchableOptionSelectProps {
  value: string;
  options: SearchableOptionSelectOption[];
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
          className="h-auto min-h-9 w-full min-w-0 justify-between whitespace-normal font-normal"
          disabled={disabled}
        >
          <span className="min-w-0 text-left [overflow-wrap:anywhere]">{selected?.name || placeholder}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-0">
        <Command>
          <CommandInput aria-label={'搜索' + ariaLabel} placeholder="输入姓名搜索" />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            {options.map(option => (
              <CommandItem
                key={option.id}
                className="min-h-11 whitespace-normal sm:min-h-9"
                value={option.id + ' ' + option.name}
                disabled={!!option.unavailableReason}
                onSelect={() => {
                  onChange(option.id);
                  setOpen(false);
                }}
              >
                <span className="min-w-0">
                  <span className="block [overflow-wrap:anywhere]">{option.name}</span>
                  {option.unavailableReason && (
                    <span className="block text-xs text-muted-foreground">{option.unavailableReason}</span>
                  )}
                </span>
                <Check className={selected?.id === option.id ? 'ml-auto h-4 w-4 shrink-0 text-primary' : 'ml-auto h-4 w-4 shrink-0 opacity-0'} />
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
