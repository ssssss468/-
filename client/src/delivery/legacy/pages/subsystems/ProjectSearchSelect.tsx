import { useState } from 'react';
import { Check, ChevronDown, LoaderCircle, Plus, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { SubsystemProjectOption } from '@shared/subsystem-management';

interface ProjectSearchSelectProps {
  value: string;
  options: SubsystemProjectOption[];
  currentLabel: string;
  disabled?: boolean;
  loading?: boolean;
  hasMore?: boolean;
  onKeywordChange: (keyword: string) => void;
  onSelect: (projectId: string) => void;
  onLoadMore?: () => void;
  onCreate?: () => void;
  createLabel?: string;
}

export default function ProjectSearchSelect({
  value,
  options,
  currentLabel,
  disabled,
  loading,
  hasMore,
  onKeywordChange,
  onSelect,
  onLoadMore,
  onCreate,
  createLabel = '新增项目',
}: ProjectSearchSelectProps) {
  const [open, setOpen] = useState(false);
  const label = currentLabel || '请选择关联项目';
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          id="subsystem-project"
          disabled={disabled}
          aria-label="关联项目"
          className="h-auto min-h-11 w-full min-w-0 justify-start whitespace-normal text-left font-normal [overflow-wrap:anywhere]"
        >
          <span className="flex-1 text-left">{label}</span>
          <ChevronDown size={14} className="shrink-0 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="flex max-h-[var(--radix-popover-content-available-height)] w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden p-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <div className="shrink-0 space-y-2 p-2">
          <div className="search-box">
            <Search size={16} />
            <Input
              autoFocus
              aria-label="搜索关联项目"
              placeholder="输入项目名称或编号模糊搜索"
              onChange={(event) => onKeywordChange(event.target.value)}
            />
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {loading && (
            <p className="px-2 py-3 text-sm text-muted-foreground">
              <LoaderCircle size={14} className="spin" /> 正在查找项目…
            </p>
          )}
          {!loading && options.length === 0 && (
            <p className="px-2 py-3 text-sm text-muted-foreground">未找到匹配项目，请换个关键词。</p>
          )}
          {options.map((project) => (
            <button
              type="button"
              key={project.id}
              disabled={disabled}
              onClick={() => {
                onSelect(project.id);
                setOpen(false);
              }}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent"
            >
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {project.name}
                {project.number ? <span className="text-muted-foreground"> · {project.number}</span> : null}
              </span>
              {value === project.id && <Check size={15} className="shrink-0 text-primary" />}
            </button>
          ))}
          {!loading && hasMore && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-1 w-full"
              onClick={() => onLoadMore?.()}
            >
              加载更多项目
            </Button>
          )}
        </div>
        {onCreate && (
          <div className="shrink-0 border-t p-2">
            <Button
              type="button"
              variant="outline"
              className="h-9 w-full justify-center gap-1"
              disabled={disabled}
              onClick={() => {
                setOpen(false);
                onCreate();
              }}
            >
              <Plus className="h-4 w-4" />
              {createLabel}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
