import { Checkbox } from '@client/src/delivery/legacy/components/ui/checkbox';
import { briefingFile } from '../../../BriefingFile';

export interface BriefingOption {
  name: string;
  url: string;
}

interface BriefingChecklistFieldProps {
  label: string;
  options: BriefingOption[];
  value: BriefingOption[];
  onChange: (next: BriefingOption[]) => void;
  loading?: boolean;
}

export default function BriefingChecklistField({
  label,
  options,
  value,
  onChange,
  loading = false,
}: BriefingChecklistFieldProps) {
  const selectedNames = new Set(value.map((item) => item.name));
  const toggle = (option: BriefingOption, checked: boolean) => {
    const next = checked
      ? [...value.filter((item) => item.name !== option.name), { name: option.name, url: option.url }]
      : value.filter((item) => item.name !== option.name);
    onChange(next);
  };
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      {loading ? (
        <p className="text-sm text-muted-foreground">正在加载可选资料…</p>
      ) : options.length ? (
        <div
          role="group"
          aria-label={label}
          className="space-y-2 rounded-md border border-border/70 p-3"
        >
          {options.map((option) => (
            <label key={option.name} className="flex items-start gap-2 text-sm">
              <Checkbox
                checked={selectedNames.has(option.name)}
                onCheckedChange={(checked) => toggle(option, checked === true)}
                aria-label={`选择${option.name}`}
              />
              <span className="min-w-0 break-words leading-5">{option.name}</span>
            </label>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">暂无可选交底资料</p>
      )}
      {value.length ? (
        <ul className="space-y-1 text-sm">
          {value.map((file, index) => (
            <li key={`${file.name}-${index}`}>{briefingFile(file.name, file.url)}</li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">未选择交底资料</p>
      )}
    </div>
  );
}
