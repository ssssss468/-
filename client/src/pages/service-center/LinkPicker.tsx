import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ChevronDown, LoaderCircle, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import type { BusinessRecord, EntityKey, ListQuery } from '@shared/api.interface';
import { useService } from './service-context';

interface PickerProps {
  target: EntityKey;
  label?: string;
  value: string[];
  labels?: string[];
  multiple?: boolean;
  scope?: Pick<ListQuery, 'providerId' | 'status'>;
  disabled?: boolean;
  onChange: (ids: string[], labels: string[]) => void;
}
export function LinkPicker({
  target,
  label,
  value,
  labels = [],
  multiple,
  scope,
  disabled,
  onChange,
}: PickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { demo, metadata, version } = useService();
  const data = useQuery({
    queryKey: ['picker', target, demo, search, scope, version],
    queryFn: () => serviceCenter.list(target, { search, demo, pageSize: 30, ...scope }),
    enabled: open && !disabled && Boolean(metadata?.connected),
  });
  const selected = (row: BusinessRecord): void => {
    if (disabled) return;
    const exists: boolean = value.includes(row.id);
    if (!multiple) {
      onChange([row.id], [row.name]);
      setOpen(false);
      return;
    }
    onChange(
      exists ? value.filter((id: string) => id !== row.id) : [...value, row.id],
      exists
        ? labels.filter((_: string, i: number) => value[i] !== row.id)
        : [...labels, row.name],
    );
  };
  return (
    <div className="link-picker">
      <div className="link-picker-value">
        <Button
          type="button"
          variant="outline"
          aria-label={label ?? '选择关联档案'}
          disabled={disabled}
          onClick={() => setOpen(!open)}
          className="picker-button"
        >
          {labels.length
            ? labels.join('、')
            : value.length
              ? '已选择 ' + value.length + ' 条'
              : '请选择档案'}
          <ChevronDown size={14} />
        </Button>
        {value.length > 0 && (
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="清除选择"
            disabled={disabled}
            onClick={() => onChange([], [])}
          >
            <X size={14} />
          </Button>
        )}
      </div>
      {open && !disabled && (
        <div className="picker-popover">
          <div className="search-box">
            <Search size={16} />
            <Input
              aria-label={target === 'contacts' ? '搜索联系人姓名或手机号' : '搜索关联档案'}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={target === 'contacts' ? '输入姓名或手机号' : '输入名称查找'}
              autoFocus
            />
          </div>
          <div className="picker-options">
            {data.isFetching && (
              <div className="small-loading">
                <LoaderCircle className="spin" size={15} />
                正在查找
              </div>
            )}
            {data.error && (
              <p className="inline-error">{getApiErrorMessage(data.error)}</p>
            )}
            {data.data?.items.map((row: BusinessRecord) => (
              <Button
                key={row.id}
                type="button"
                variant="ghost"
                className="picker-option"
                onClick={() => selected(row)}
              >
                <span>{row.name}{target === 'contacts' && row.values['电话'] ? ' · ' + String(row.values['电话'] ?? '') : ''}</span>
                {value.includes(row.id) && <Check size={15} />}
              </Button>
            ))}
            {!data.isFetching && !data.data?.items.length && !data.error && (
              <p className="picker-empty">未找到档案，请先在基础资料中建立。</p>
            )}
            {data.data?.hasMore && (
              <p className="picker-empty">{target === 'contacts' ? '还有更多结果，请输入更完整的姓名或手机号。' : '还有更多结果，请输入更具体的名称。'}</p>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setOpen(false)}
          >
            完成选择
          </Button>
        </div>
      )}
    </div>
  );
}
