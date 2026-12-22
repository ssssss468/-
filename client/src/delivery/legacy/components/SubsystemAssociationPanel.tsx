import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { ChevronDown, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api-error';
import { subsystemIdentity } from '@shared/subsystem-display';
import type { GridCreatedRecord } from '@shared/grid-association-create';
import type { SubsystemAssociationDocument, AssociationSubsystem } from './subsystem-association-contract';
import { GridAssociationCreate } from '../../GridAssociationCreate';

export interface SubsystemSelectionState {
  ids: string[];
  dirty: boolean;
  candidateCount: number;
  loading: boolean;
}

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
  currentProjectRecordId = '', onSelectionChange,
}: {
  ticketId: string;
  readOnly?: boolean;
  disabled?: boolean;
  projectRecordId?: string;
  currentProjectRecordId?: string;
  onSelectionChange?: (state: SubsystemSelectionState) => void;
}) {
  const cache = useQueryClient();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selection, setSelection] = useState<string[] | null>(null);
  const [createdItems, setCreatedItems] = useState<AssociationSubsystem[]>([]);
  const queryProjectId = projectRecordId && projectRecordId !== currentProjectRecordId
    ? projectRecordId : '';
  const endpoint = `/api/delivery-migrated/delivery/tickets/${ticketId}/subsystem-association`;
  const queryKey = ['subsystem-association', ticketId, queryProjectId, undefined] as const;
  const query = useQuery({
    queryKey,
    queryFn: async () => (await http.get<SubsystemAssociationDocument>(endpoint, {
      params: { pageSize: 100, ...(queryProjectId ? { projectRecordId: queryProjectId } : {}) },
    })).data,
    retry: false,
  });
  useEffect(() => {
    setPickerOpen(false);
    setCreating(false);
    setSelection(null);
    setCreatedItems([]);
  }, [ticketId, queryProjectId]);

  const doc = query.data;
  const items: AssociationSubsystem[] = [...(doc?.items ?? [])];
  for (const item of createdItems) {
    if (!items.some(value => value.id === item.id)) items.push(item);
  }
  const savedId = doc?.selected?.[0]?.id ?? '';
  const usingCurrentProject = queryProjectId === '';
  const effectiveSelection = selection ?? (usingCurrentProject && savedId ? [savedId] : []);
  const selectedId = effectiveSelection[0] ?? '';
  const dirty = usingCurrentProject ? selectedId !== savedId : effectiveSelection.length > 0;
  const editable = Boolean(doc?.canEdit) && !readOnly;
  const locked = !editable || disabled || query.isFetching || query.isError;
  const findItem = (id: string) => items
    .find(item => item.id === id) ?? doc?.selected.find(item => item.id === id);
  const triggerLabel = selectedId && findItem(selectedId)
    ? subsystemIdentity(findItem(selectedId)!)
    : selectedId ? selectedId : '请选择子系统';
  const selectedKey = effectiveSelection.join('|');
  const candidateCount = items.length;
  const loading = query.isLoading || query.isFetching;
  useEffect(() => {
    onSelectionChange?.({
      ids: selectedKey ? selectedKey.split('|') : [],
      dirty,
      candidateCount,
      loading,
    });
  }, [onSelectionChange, selectedKey, dirty, candidateCount, loading]);

  const handleCreated = (record: GridCreatedRecord) => {
    const item = createdItem(record);
    setCreatedItems(previous => [...previous.filter(value => value.id !== item.id), item]);
    setSelection([item.id]);
    setPickerOpen(false);
    void Promise.all([
      cache.invalidateQueries({ queryKey: ['subsystem-association', ticketId] }),
      cache.invalidateQueries({ queryKey: ['base-subsystem-catalog'] }),
      cache.invalidateQueries({ queryKey: ['project-resources'] }),
    ]);
  };

  const selectedList = doc?.selected.length ? (
    <ul className="space-y-2">
      {doc.selected.map(item => (
        <li key={item.id} className="flex min-w-0 items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
          <div className="min-w-0 space-y-0.5">
            <p className="break-words font-medium">{subsystemIdentity(item)}</p>
            <p className="break-words text-xs text-muted-foreground">ParkCode：{item.parkcode || '未取得'}</p>
            {!!item.missingFields?.length && (
              <p className="text-xs text-amber-700">资料缺失：{item.missingFields.join('、')}</p>
            )}
          </div>
        </li>
      ))}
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
              <RadioGroup
                aria-label="选择关联子系统"
                value={selectedId}
                onValueChange={value => {
                  if (!value) return;
                  setSelection([value]);
                  setPickerOpen(false);
                }}
                className="gap-1"
              >
                {items.map(item => {
                  const disabledItem = locked || !item.id.startsWith('base:') || !!item.missingFields?.length;
                  const inputId = `subsystem-radio-${ticketId}-${item.id}`;
                  return (
                    <div key={item.id} className="flex min-w-0 items-start gap-3 rounded-md px-2 py-2 hover:bg-muted/50">
                      <RadioGroupItem
                        id={inputId}
                        className="mt-0.5 shrink-0"
                        value={item.id}
                        disabled={disabledItem}
                      />
                      <label htmlFor={inputId} className={`min-w-0 flex-1 space-y-0.5 ${disabledItem ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
                        <span className="block text-sm font-medium [overflow-wrap:anywhere]">{subsystemIdentity(item)}</span>
                        <span className="block text-xs text-muted-foreground">ParkCode：{item.parkcode || '未取得'}</span>
                        {!!item.missingFields?.length && (
                          <span className="block text-xs text-amber-700">资料缺失：{item.missingFields.join('、')}</span>
                        )}
                      </label>
                    </div>
                  );
                })}
              </RadioGroup>
            )}
          </PopoverContent>
        </Popover>
        {usingCurrentProject && (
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
        )}
      </div>
      {items.length === 0 && !query.isFetching && (
        <p className="text-sm text-muted-foreground">该项目暂无子系统档案。</p>
      )}
      {creating && usingCurrentProject && (
        <GridAssociationCreate
          ticketId={ticketId}
          revision={doc.revision}
          kind="subsystem"
          projectRecordId={currentProjectRecordId}
          onCreated={handleCreated}
          onCancel={() => setCreating(false)}
        />
      )}
    </div>
  );
}
