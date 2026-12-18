import { useMemo, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { pinyin } from 'pinyin-pro';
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
  phone?: string;
  unavailableReason?: string;
}

function optionLabel(option: SearchableOptionSelectOption): string {
  return option.phone ? `${option.name} ${option.phone}` : option.name;
}

function searchTokens(name: string, phone?: string): string[] {
  const lower: string = name.toLowerCase();
  const syllables: string[] = pinyin(name, { toneType: 'none', type: 'array' });
  const full: string = syllables.join('').toLowerCase();
  const initials: string = pinyin(name, {
    pattern: 'first',
    toneType: 'none',
    type: 'array',
  }).join('').toLowerCase();
  const digits: string = (phone ?? '').replace(/\s+/g, '');
  return digits ? [lower, full, initials, digits] : [lower, full, initials];
}

function fuzzyFilter(
  _value: string,
  search: string,
  keywords?: string[],
): number {
  const query: string = search.trim().toLowerCase();
  if (!query) return 1;
  const terms: string[] = query.split(/\s+/);
  const tokens: string[] = keywords ?? [];
  return terms.every((term: string) =>
    tokens.some((token: string) => token.includes(term)),
  )
    ? 1
    : 0;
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
  const keywordsById: Map<string, string[]> = useMemo(
    () =>
      new Map(
        options.map((option: SearchableOptionSelectOption) => [
          option.id,
          searchTokens(option.name, option.phone),
        ]),
      ),
    [options],
  );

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
          <span className="min-w-0 text-left [overflow-wrap:anywhere]">{selected ? optionLabel(selected) : placeholder}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-0">
        <Command filter={fuzzyFilter}>
          <CommandInput aria-label={'搜索' + ariaLabel} placeholder="输入姓名、手机号或拼音搜索" />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            {options.map(option => (
              <CommandItem
                key={option.id}
                className="min-h-11 whitespace-normal sm:min-h-9"
                value={option.id + ' ' + optionLabel(option)}
                keywords={keywordsById.get(option.id)}
                disabled={!!option.unavailableReason}
                onSelect={() => {
                  onChange(option.id);
                  setOpen(false);
                }}
              >
                <span className="min-w-0">
                  <span className="block [overflow-wrap:anywhere]">{option.name}{option.phone && <span className="ml-2 text-muted-foreground">{option.phone}</span>}</span>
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
