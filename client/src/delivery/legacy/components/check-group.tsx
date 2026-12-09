import { Checkbox } from '@client/src/delivery/legacy/components/ui/checkbox';
import { Label } from '@client/src/delivery/legacy/components/ui/label';

export interface CheckGroupOption<T extends string> {
  value: T;
  label: string;
}

interface CheckGroupProps<T extends string> {
  idPrefix: string;
  value: T[];
  options: CheckGroupOption<T>[];
  onChange: (next: T[]) => void;
  scrollable?: boolean;
}

export function CheckGroup<T extends string>({
  idPrefix,
  value,
  options,
  onChange,
  scrollable = false,
}: CheckGroupProps<T>) {
  if (options.length === 0) {
    return <p className="text-sm text-muted-foreground">暂无可选项</p>;
  }

  return (
    <div
      className={`flex flex-wrap gap-x-5 gap-y-2 rounded-md border p-3${
        scrollable ? ' max-h-40 overflow-y-auto' : ''
      }`}
    >
      {options.map((option: CheckGroupOption<T>) => {
        const id = `${idPrefix}-${option.value}`;
        const checked = value.includes(option.value);
        return (
          <div key={option.value} className="flex items-center gap-2">
            <Checkbox
              id={id}
              checked={checked}
              onCheckedChange={(next) =>
                onChange(
                  next === true
                    ? [...value, option.value]
                    : value.filter((item: T) => item !== option.value),
                )
              }
            />
            <Label htmlFor={id} className="font-normal">
              {option.label}
            </Label>
          </div>
        );
      })}
    </div>
  );
}
