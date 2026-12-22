import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { ChevronDown, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api-error';
import { subsystemIdentity } from '@shared/subsystem-display';
import type { GridCreatedRecord } from '@shared/grid-association-create';
import type { SubsystemAssociationDocument, AssociationSubsystem } from './subsystem-association-contract';
import { GridAssociationCreate } from '../../GridAssociationCreate';

const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && a.every(id => b.includes(id));

function createdItem(record: GridCreatedRecord): AssociationSubsystem {
  return {
    id: record.id,
    name: record.number || record.name,
    number: record.number,
    softwareSystem: record.softwareSystem || '',
    systemSoftware: record.softwareType || '',
    parkcode: record.parkcode ?? null,
    sourceParkcode: null,
    productType: '',
    projectId: '',
    contractId: '',
    createdAt: new Date().toISOString(),
    authorizationTime: null,
    carparkCount: null,
    channelCount: null,
    address: null,
  };
}

export default function SubsystemAssociationPanel({
  ticketId, readOnly = false, disabled = false, projectRecordId = '',
}: {
  ticketId: string;
  readOnly?: boolean;
  disabled?: boolean;
  projectRecordId?: string;
}) {
  const cache = useQueryClient();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selection, setSelection] = useState<string[] | null>(null);
  const [baseRevision, setBaseRevision] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [saveError, setSaveError] = useState('');
  const [createdItems, setCreatedItems] = useState<AssociationSubsystem[]>([]);
  const endpoint = `/api/delivery-migrated/delivery/tickets/${ticketId}/subsystem-association`;
  const queryKey = ['subsystem-association', ticketId, '', undefined] as const;
  const query = useQuery({
    queryKey,
    queryFn: async () => (await http.get<SubsystemAssociationDocument>(endpoint, {
      params: { pageSize: 100 },
    })).data,
    retry: false,
  });
  useEffect(() => {
    setPickerOpen(false);
    setCreating(false);
    setSelection(null);
    setBaseRevision(undefined);
    setSaving(false);
    setFeedback('');
    setSaveError('');
    setCreatedItems([]);
  }, [ticketId]);

  const doc = query.data;
  const selected = selection ?? doc?.selected.map(item => item.id) ?? [];
  const dirty = selection !== null && (!doc || !sameIds(selection, doc.selected.map(item => item.id)));
  const editable = Boolean(doc?.canEdit) && !readOnly;
  const locked = !editable || saving || disabled || query.isFetching || query.isError;
  const items: AssociationSubsystem[] = [...(doc?.items ?? [])];
  for (const item of [...(doc?.selected ?? []), ...createdItems]) {
    if (!items.some(value => value.id === item.id)) items.push(item);
  }
  const findItem = (id: string) => items.find(item => item.id === id);
  const triggerLabel = selected.length === 0
    ? '请选择子系统'
    : selected.length === 1 && findItem(selected[0])
      ? subsystemIdentity(findItem(selected[0])!)
      : `已选择 ${selected.length} 个子系统`;

  const refreshRelated = async () => {
    try {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['subsystem-association', ticketId] }),
        ...['ticket', 'm-ticket', 'delivery-fields', 'delivery-subsystems', 'debugging-execution', 'construction-execution', 'project-association', 'association-ticket'].map(name =>
          cache.invalidateQueries({ queryKey: [name, ticketId] })),
        ...['tickets', 'm-tickets', 'm-delivery-list', 'my-work', 'my-work-list', 'mobile-work'].map(name =>
          cache.invalidateQueries({ queryKey: [name] })),
      ]);
      return true;
    } catch {
      return false;
    }
  };

  const save = async () => {
    if (saving || locked || !dirty || !selected.length || !doc) return;
    setSaving(true);
    setFeedback('');
    setSaveError('');
    try {
      const updated = (await http.put<SubsystemAssociationDocument>(endpoint, {
        revision: baseRevision ?? doc.revision, subsystemIds: selected,
      })).data;
      cache.setQueryData(queryKey, updated);
      setSelection(null);
      setBaseRevision(undefined);
      setFeedback('子系统关联与正式 ParkCode 已回填工单详情。');
      const refreshed = await refreshRelated();
      if (!refreshed) setFeedback('子系统关联已保存，部分页面资料刷新暂时失败，请稍后刷新后继续。');
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status;
      if (status === 409) {
        const latest = await query.refetch();
        if (!latest.isError && latest.data) {
          setBaseRevision(latest.data.revision);
          setSaveError('工单已被更新，已读取最新资料并保留你的选择，请核对后再保存。');
        } else {
          setSaveError('工单已被更新，本次未保存，请稍后重试。');
        }
      } else {
        setSaveError(getApiErrorMessage(error, '子系统关联保存失败，已保留选择，请重试。'));
        void query.refetch();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreated = (record: GridCreatedRecord) => {
    const item = createdItem(record);
    setCreatedItems(previous => [...previous.filter(value => value.id !== item.id), item]);
    setSelection(previous => [...new Set([
      ...(previous ?? doc?.selected.map(value => value.id) ?? []),
      item.id,
    ])]);
    setBaseRevision(previous => previous ?? doc?.revision);
    setFeedback('子系统已创建并选中，请保存关联后回填工单。');
    setSaveError('');
    setPickerOpen(false);
    void Promise.all([
      cache.invalidateQueries({ queryKey: ['subsystem-association', ticketId] }),
      cache.invalidateQueries({ queryKey: ['base-subsystem-catalog'] }),
      cache.invalidateQueries({ queryKey: ['project-resources'] }),
    ]);
  };

  const toggle = (id: string, checked: boolean) => {
    if (!doc) return;
    setBaseRevision(previous => previous ?? doc.revision);
    setSelection(previous => {
      const current = previous ?? doc.selected.map(item => item.id);
      return checked ? [...new Set([...current, id])] : current.filter(value => value !== id);
    });
    setFeedback('');
    setSaveError('');
  };

  const selectedList = selected.length > 0 ? (
    <ul className="space-y-2">
      {selected.map(id => {
        const item = findItem(id);
        return (
          <li key={id} className="flex min-w-0 items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
            <div className="min-w-0 space-y-0.5">
              <p className="break-words font-medium">{item ? subsystemIdentity(item) : id}</p>
              <p className="break-words text-xs text-muted-foreground">ParkCode：{item?.parkcode || '未取得'}</p>
              {!!item?.missingFields?.length && (
                <p className="text-xs text-amber-700">资料缺失：{item.missingFields.join('、')}</p>
              )}
            </div>
            {editable && (
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="shrink-0"
                aria-label={`移除 ${item ? subsystemIdentity(item) : id}`}
                disabled={locked}
                onClick={() => toggle(id, false)}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  ) : null;

  if (query.isLoading) {
    return (
      <div className="space-y-2" role="status" aria-label="正在读取子系统">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-2/3" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div role="alert" className="space-y-2 text-sm">
        <p className="text-destructive">{getApiErrorMessage(query.error, '子系统资料查询失败，请重试。')}</p>
        <Button variant="outline" size="sm" onClick={() => void query.refetch()}>重试</Button>
      </div>
    );
  }
  if (!doc) return null;

  if (!editable) {
    return (
      <div className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
        {doc.lockedReason && <p className="text-sm text-muted-foreground">{doc.lockedReason}</p>}
        {selectedList}
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={pickerOpen}
              aria-label="关联子系统"
              className="h-auto min-h-11 w-full min-w-0 justify-between whitespace-normal text-left font-normal sm:flex-1"
              disabled={locked}
            >
              <span className="min-w-0 truncate">{triggerLabel}</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="max-h-[var(--radix-popover-content-available-height)] w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] overflow-y-auto p-1"
          >
            {items.length === 0 ? (
              <p className="px-2 py-3 text-sm text-muted-foreground">该项目暂无子系统，可创建子系统。</p>
            ) : (
              <div className="space-y-1">
                {items.map(item => (
                  <label key={item.id} className="flex min-w-0 cursor-pointer items-start gap-3 rounded-md px-2 py-2 hover:bg-muted/50">
                    <Checkbox
                      className="mt-0.5"
                      checked={selected.includes(item.id)}
                      disabled={locked || !item.id.startsWith('base:') || !!item.missingFields?.length}
                      onCheckedChange={checked => toggle(item.id, checked === true)}
                      aria-label={`选择 ${subsystemIdentity(item)}`}
                    />
                    <span className="min-w-0 space-y-0.5">
                      <span className="block text-sm font-medium [overflow-wrap:anywhere]">{subsystemIdentity(item)}</span>
                      <span className="block text-xs text-muted-foreground">ParkCode：{item.parkcode || '未取得'}</span>
                      {!!item.missingFields?.length && (
                        <span className="block text-xs text-amber-700">资料缺失：{item.missingFields.join('、')}</span>
                      )}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </PopoverContent>
        </Popover>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 shrink-0"
          disabled={locked || query.isFetching}
          onClick={() => setCreating(true)}
        >
          <Plus className="mr-1 h-4 w-4" />
          创建子系统
        </Button>
      </div>
      {selectedList}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={locked || !dirty || !selected.length}
          onClick={() => void save()}
        >
          {saving ? '正在保存…' : '保存关联并回填工单'}
        </Button>
      </div>
      {dirty && !selected.length && (
        <p className="text-sm text-amber-700">关联不能清空，请至少选择一项正式子系统。</p>
      )}
      {feedback && <p role="status" className="text-sm text-emerald-700">{feedback}</p>}
      {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
      {creating && (
        <GridAssociationCreate
          ticketId={ticketId}
          revision={baseRevision ?? doc.revision}
          kind="subsystem"
          projectRecordId={projectRecordId}
          onCreated={handleCreated}
          onCancel={() => setCreating(false)}
        />
      )}
    </div>
  );
}
