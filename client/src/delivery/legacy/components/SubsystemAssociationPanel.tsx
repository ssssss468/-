import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { ChevronDown, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Skeleton } from '@/components/ui/skeleton';
import { getApiErrorMessage } from '@/lib/api-error';
import { subsystemIdentity, subsystemOptionLabel } from '@shared/subsystem-display';
import { subsystemCountRules } from '@shared/subsystem-management';
import type { GridCreatedRecord } from '@shared/grid-association-create';
import type { SubsystemAssociationDocument, AssociationSubsystem } from './subsystem-association-contract';
import { GridAssociationCreate } from '../../GridAssociationCreate';

export interface SubsystemSelectionState {
  ids: string[];
  dirty: boolean;
  candidateCount: number;
  loading: boolean;
  channelCount: string;
  channelCountValid: boolean;
  channelCountRequired: boolean;
  parkingSpaceCount: string;
  parkingSpaceCountValid: boolean;
  parkingSpaceCountRequired: boolean;
}

function createdItem(record: GridCreatedRecord): AssociationSubsystem {
  return {
    id: record.id,
    name: record.name || record.number || '',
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
    channelCount: record.channelCount ?? null,
    parkingSpaceCount: record.parkingSpaceCount ?? null,
    address: null,
  };
}

const systemOf = (item: AssociationSubsystem | undefined) =>
  item?.softwareSystem || item?.productType || '';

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
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [spaceCounts, setSpaceCounts] = useState<Record<string, string>>({});
  const [createdItems, setCreatedItems] = useState<AssociationSubsystem[]>([]);
  const queryProjectId = projectRecordId && projectRecordId !== currentProjectRecordId
    ? projectRecordId : '';
  const targetProjectRecordId = queryProjectId || currentProjectRecordId;
  const endpoint = `/api/delivery-migrated/delivery/tickets/${ticketId}/subsystem-association`;
  const queryKey = ['subsystem-association', ticketId, queryProjectId, undefined] as const;
  const query = useQuery({
    queryKey,
    queryFn: async () => (await http.get<SubsystemAssociationDocument>(endpoint, {
      params: { pageSize: 100, ...(queryProjectId ? { projectRecordId: queryProjectId } : {}) },
    })).data,
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    setPickerOpen(false);
    setCreating(false);
    setSelection(null);
    setCounts({});
    setSpaceCounts({});
    setCreatedItems([]);
  }, [ticketId, queryProjectId]);

  const doc = query.data;
  const items: AssociationSubsystem[] = [...(doc?.items ?? [])];
  for (const item of createdItems) {
    if (!items.some(value => value.id === item.id)) items.push(item);
  }
  const savedItem = doc?.selected?.[0];
  const savedId = savedItem?.id ?? '';
  const usingCurrentProject = queryProjectId === '';
  const effectiveSelection = selection ?? (usingCurrentProject && savedId ? [savedId] : []);
  const selectedId = effectiveSelection[0] ?? '';
  const findItem = (id: string) => {
    const candidate = items.find(item => item.id === id);
    const saved = doc?.selected.find(item => item.id === id);
    if (!candidate) return saved;
    if (!usingCurrentProject || !saved) return candidate;
    return { ...candidate, channelCount: saved.channelCount, parkingSpaceCount: saved.parkingSpaceCount };
  };
  const selectedItem = selectedId ? findItem(selectedId) : undefined;
  const countRules = subsystemCountRules(systemOf(selectedItem));
  const countRequired = !!selectedId && countRules.channelCount;
  const spaceRequired = !!selectedId && countRules.parkingSpaceCount;
  const countValue = selectedId
    ? counts[selectedId] ?? (selectedItem?.channelCount == null ? '' : String(selectedItem.channelCount))
    : '';
  const spaceValue = selectedId
    ? spaceCounts[selectedId] ?? (selectedItem?.parkingSpaceCount == null ? '' : String(selectedItem.parkingSpaceCount))
    : '';
  const countNumber = countValue.trim() === '' ? null : Number(countValue);
  const spaceNumber = spaceValue.trim() === '' ? null : Number(spaceValue);
  const countValid = !selectedId || !countRules.channelCount || (countNumber !== null &&
    Number.isInteger(countNumber) && countNumber >= 1 && countNumber <= 1000);
  const spaceValid = !selectedId || !countRules.parkingSpaceCount || (spaceNumber !== null &&
    Number.isInteger(spaceNumber) && spaceNumber >= 1 && spaceNumber <= 1000000);
  const savedCountText = savedItem?.channelCount == null ? '' : String(savedItem.channelCount);
  const savedSpaceText = savedItem?.parkingSpaceCount == null ? '' : String(savedItem.parkingSpaceCount);
  const countChanged = selectedId === savedId &&
    ((countRules.channelCount && countValue.trim() !== savedCountText) ||
      (countRules.parkingSpaceCount && spaceValue.trim() !== savedSpaceText));
  const dirty = usingCurrentProject ? (selectedId !== savedId || countChanged) : effectiveSelection.length > 0;
  const editable = Boolean(doc?.canEdit) && !readOnly;
  const createProjectRecordId = targetProjectRecordId || doc?.projectRecordId || '';
  const canCreate = Boolean(createProjectRecordId);
  const locked = !editable || disabled || query.isLoading || query.isError;
  const triggerLabel = selectedId && selectedItem
    ? subsystemOptionLabel(selectedItem)
    : selectedId ? selectedId : '请选择子系统';
  const selectedKey = effectiveSelection.join('|');
  const candidateCount = items.length;
  const loading = query.isLoading;
  useEffect(() => {
    onSelectionChange?.({
      ids: selectedKey ? selectedKey.split('|') : [],
      dirty,
      candidateCount,
      loading,
      channelCount: selectedId && countRules.channelCount ? countValue.trim() : '',
      channelCountValid: countValid,
      channelCountRequired: countRequired,
      parkingSpaceCount: selectedId && countRules.parkingSpaceCount ? spaceValue.trim() : '',
      parkingSpaceCountValid: spaceValid,
      parkingSpaceCountRequired: spaceRequired,
    });
  }, [onSelectionChange, selectedKey, dirty, candidateCount, loading, selectedId, countValue, spaceValue,
    countValid, spaceValid, countRequired, spaceRequired, countRules.channelCount, countRules.parkingSpaceCount]);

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
            {item.name && item.name !== item.number && (
              <p className="break-words text-xs text-muted-foreground">子系统名称：{item.name}</p>
            )}
            <p className="break-words text-xs text-muted-foreground">ParkCode：{item.parkcode || '未取得'}</p>
            {item.parkingSpaceCount != null && (
              <p className="break-words text-xs text-muted-foreground">车位数：{item.parkingSpaceCount}</p>
            )}
            {systemOf(item) === '停车收费系统' && item.channelCount != null && (
              <p className="break-words text-xs text-muted-foreground">通道数：{item.channelCount}</p>
            )}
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
            className="flex max-h-[var(--radix-popover-content-available-height)] w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] flex-col gap-0 overflow-hidden p-0"
          >
            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
              {items.length === 0 ? (
                <p className="px-2 py-3 text-sm text-muted-foreground">
                  {canCreate ? '该项目暂无子系统，可点击下方「新增子系统」。' : '该项目暂无子系统档案。'}
                </p>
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
                          <span className="block text-sm font-medium [overflow-wrap:anywhere]">{subsystemOptionLabel(item)}</span>
                          <span className="block text-xs text-muted-foreground">子系统编号：{subsystemIdentity(item)}</span>
                          <span className="block text-xs text-muted-foreground">ParkCode：{item.parkcode || '未取得'}</span>
                          {item.parkingSpaceCount != null && (
                            <span className="block text-xs text-muted-foreground">车位数：{item.parkingSpaceCount}</span>
                          )}
                          {systemOf(item) === '停车收费系统' && item.channelCount != null && (
                            <span className="block text-xs text-muted-foreground">通道数：{item.channelCount}</span>
                          )}
                          {!!item.missingFields?.length && (
                            <span className="block text-xs text-amber-700">资料缺失：{item.missingFields.join('、')}</span>
                          )}
                        </label>
                      </div>
                    );
                  })}
                </RadioGroup>
              )}
            </div>
            {canCreate && (
              <div className="shrink-0 border-t p-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 w-full justify-center gap-1"
                  disabled={locked || query.isFetching}
                  onClick={() => {
                    setPickerOpen(false);
                    setCreating(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  新增子系统
                </Button>
              </div>
            )}
          </PopoverContent>
        </Popover>
      {selectedId && (spaceRequired || countRequired) && (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {spaceRequired && (
            <div className="space-y-1 sm:max-w-xs sm:flex-1">
              <Label htmlFor={`subsystem-space-${ticketId}`} className="block text-sm font-medium">
                车位数 *
              </Label>
              <Input
                id={`subsystem-space-${ticketId}`}
                type="number"
                min={1}
                max={1000000}
                inputMode="numeric"
                className="h-11"
                value={spaceValue}
                disabled={locked}
                aria-invalid={!spaceValid}
                placeholder="请填写车位数"
                onChange={event => {
                  setSpaceCounts(previous => ({ ...previous, [selectedId]: event.target.value }));
                }}
              />
              {!spaceValid && (
                <p role="alert" className="text-sm text-destructive">请填写 1–1000000 的车位数。</p>
              )}
            </div>
          )}
          {countRequired && (
            <div className="space-y-1 sm:max-w-xs sm:flex-1">
              <Label htmlFor={`subsystem-channel-${ticketId}`} className="block text-sm font-medium">
                通道数 *
              </Label>
              <Input
                id={`subsystem-channel-${ticketId}`}
                type="number"
                min={1}
                max={1000}
                inputMode="numeric"
                className="h-11"
                value={countValue}
                disabled={locked}
                aria-invalid={!countValid}
                placeholder="请填写通道数"
                onChange={event => {
                  setCounts(previous => ({ ...previous, [selectedId]: event.target.value }));
                }}
              />
              {!countValid && (
                <p role="alert" className="text-sm text-destructive">请填写 1–1000 的通道数。</p>
              )}
            </div>
          )}
        </div>
      )}
      {items.length === 0 && !query.isFetching && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">该项目暂无子系统档案。</p>
          {canCreate && !pickerOpen && (
            <Button
              type="button"
              variant="outline"
              className="h-9 w-full justify-center gap-1"
              disabled={locked}
              onClick={() => setCreating(true)}
            >
              <Plus className="h-4 w-4" />
              新增子系统
            </Button>
          )}
        </div>
      )}
      {creating && (
        <GridAssociationCreate
          ticketId={ticketId}
          revision={doc.revision}
          kind="subsystem"
          projectRecordId={createProjectRecordId}
          onCreated={handleCreated}
          onCancel={() => setCreating(false)}
        />
      )}
    </div>
  );
}
