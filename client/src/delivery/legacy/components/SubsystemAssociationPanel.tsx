import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { Checkbox } from '@client/src/components/ui/checkbox';
import { getErrorMessage } from '../utils/api-error';
import type { ExecutionGuard } from '../pages/ticket-detail/useExecutionGuard';
import { useExecutionGuard } from '../pages/ticket-detail/useExecutionGuard';
import type { SubsystemAssociationDocument, AssociationSubsystem } from './subsystem-association-contract';
import { subsystemIdentity } from '@shared/subsystem-display';

const sameIds = (a: string[], b: string[]) =>
  a.length === b.length && a.every(id => b.includes(id));

export default function SubsystemAssociationPanel({
  ticketId, readOnly = false, disabled = false, onGuardChange, readOnlyItems, prepareMode = false, createdReference, createdName,
}: {
  ticketId: string;
  readOnly?: boolean;
  disabled?: boolean;
  onGuardChange?: (value: ExecutionGuard) => void;
  readOnlyItems?: AssociationSubsystem[];
  prepareMode?: boolean;
  createdReference?: string;
  createdName?: string;
}) {
  const cache = useQueryClient();
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [cursor, setCursor] = useState<string>();
  const [selection, setSelection] = useState<string[] | null>(null);
  const [baseRevision, setBaseRevision] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [saveError, setSaveError] = useState('');
  const [conflict, setConflict] = useState(false);
  const sending = useRef(false);
  const known = useRef(new Map<string, Pick<AssociationSubsystem, 'id' | 'name'>>());
  const consumedCreated = useRef<string | undefined>(undefined);
  const endpoint = `/api/delivery-migrated/delivery/tickets/${ticketId}/subsystem-association`;
  const key = ['subsystem-association', ticketId, search, cursor];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await http.get<SubsystemAssociationDocument>(endpoint, {
      params: { search, cursor, pageSize: 20 },
    })).data,
    retry: false,
    enabled: !(readOnly && readOnlyItems),
  });
  const doc = readOnly && readOnlyItems ? {
    ticketId, revision: 0, canEdit: false, lockedReason: '当前仅可查看子系统关联。',
    selected: readOnlyItems, items: [], hasMore: false,
  } as SubsystemAssociationDocument : query.data;
  // A background refresh must never replace an unsubmitted selection or its revision.
  useEffect(() => {
    for (const item of [...(doc?.selected ?? []), ...(doc?.items ?? [])]) known.current.set(item.id, item);
  }, [doc]);
  useEffect(() => {
    if (!createdReference || consumedCreated.current === createdReference || !doc?.canEdit || readOnly) return;
    if (!/^base:rec[a-zA-Z0-9]+$/.test(createdReference)) return;
    consumedCreated.current = createdReference;
    if (createdName) known.current.set(createdReference, { id: createdReference, name: createdName });
    setSelection(previous => [...new Set([...(previous ?? doc.selected.map(item => item.id)), createdReference])]);
    setBaseRevision(previous => previous ?? doc.revision);
    setFeedback('正式子系统已创建并选中，请保存关联后回填工单。');
  }, [createdReference, createdName, doc, readOnly]);
  const selected = selection ?? doc?.selected.map(item => item.id) ?? [];
  const dirty = selection !== null && (!doc || !sameIds(selection, doc.selected.map(item => item.id)));
  useExecutionGuard(dirty, saving, onGuardChange);
  const editable = Boolean(doc?.canEdit) && !readOnly;
  const locked = !editable || saving || disabled || query.isFetching || query.isError;
  const describe = (item: AssociationSubsystem) => <div className="min-w-0 space-y-1 text-sm">
    <p className="break-words font-medium">{subsystemIdentity(item)}</p>
    <p className="break-words text-muted-foreground">软件系统：{item.softwareSystem || '待补充'}</p>
    {item.name && item.name !== item.number && <p className="break-words text-muted-foreground">历史记录名称：{item.name}</p>}
    <p className="break-words text-muted-foreground">软件：{item.systemSoftware || '未填写'}</p>
    <p className="break-words">正式 parkcode：{item.parkcode || '未取得'}</p>
    <p className="break-words text-muted-foreground">来源 parkcode（待核实）：{item.sourceParkcode || '未提供'}</p>
    {!item.id.startsWith('base:') && <p className="text-muted-foreground">历史关联，仅可查看</p>}
    {!!item.missingFields?.length && <p className="text-amber-700">资料缺失：{item.missingFields.join('、')}，请联系档案维护人员补齐。</p>}
  </div>;
  async function refreshRelated() {
    return Promise.allSettled([
      cache.invalidateQueries({ queryKey: ['subsystem-association', ticketId] }, { throwOnError: true }),
      ...['ticket', 'm-ticket', 'delivery-fields', 'delivery-subsystems', 'debugging-execution', 'construction-execution', 'project-association', 'association-ticket'].map(name =>
        cache.invalidateQueries({ queryKey: [name, ticketId] }, { throwOnError: true })),
      ...['tickets', 'm-tickets', 'm-delivery-list', 'my-work', 'my-work-list', 'mobile-work'].map(name =>
        cache.invalidateQueries({ queryKey: [name] }, { throwOnError: true })),
    ]);
  }
  async function save() {
    if (sending.current || locked || !dirty || !selected.length || conflict || !doc) return;
    sending.current = true;
    setSaving(true); setFeedback(''); setSaveError('');
    try {
      const updated = (await http.put<SubsystemAssociationDocument>(endpoint, {
        revision: baseRevision ?? doc.revision, subsystemIds: selected,
      })).data;
      // PUT returns the unfiltered document: reset paging so candidates match the cache key.
      await cache.cancelQueries({ queryKey: ['subsystem-association', ticketId] });
      cache.setQueryData(['subsystem-association', ticketId, '', undefined], updated);
      setSearch(''); setSearchInput(''); setCursor(undefined);
      setSelection(null); setBaseRevision(undefined); setConflict(false);
      setFeedback(prepareMode ? '子系统关联与正式编码已回填工单。开始调试仍须满足施工及审批条件。' : '子系统关联已保存，可继续原调试流程。');
      // Execution panels keep their local dirty drafts while these queries refresh.
      const refreshed = await refreshRelated();
      if (refreshed.some(result => result.status === 'rejected')) {
        setFeedback('子系统关联已保存，部分页面资料刷新暂时失败，请稍后刷新后继续。');
      }
    } catch (error) {
      const status = (error as { response?: { status?: number } }).response?.status;
      if (status === 409) {
        setConflict(true);
        setSaveError('工单已被更新，本次未保存。已保留你的选择，请刷新最新资料后核对再保存。');
      } else setSaveError(getErrorMessage(error, '子系统关联保存失败，已保留选择，请重试。'));
      // Re-read authorization/stage after rejection, retaining selection and its revision.
      void query.refetch();
    } finally {
      sending.current = false; setSaving(false);
    }
  }
  return <section aria-label="子系统关联" className="min-w-0 space-y-4 rounded-xl border bg-background p-4 [overflow-wrap:anywhere]">
    <h3 className="font-semibold">关联子系统</h3>
    <p className="text-sm text-muted-foreground">{prepareMode
      ? '选择本项目正式子系统并保存，正式 ParkCode 将随关联显示在工单中。没有合适档案时，可使用本页的新建子系统入口。'
      : '选择本项目已有正式档案。选择后需保存才会生效；本页不新建或修改子系统档案。'}</p>
    {query.isLoading && <p role="status">正在查询子系统资料…</p>}
    {query.isError && <div role="alert" className="space-y-2 text-sm">
      <p className="text-destructive">{getErrorMessage(query.error, '子系统资料查询失败，请重试。查询故障不代表没有档案。')}</p>
      <Button variant="outline" onClick={() => void query.refetch()}>重试查询</Button>
    </div>}
    {doc && <>
      {(!editable || doc.lockedReason) && <p className="text-sm text-muted-foreground">{doc.lockedReason || '当前仅可查看子系统关联。'}</p>}
      <div className="space-y-2">
        <p className="text-sm font-medium">已保存关联（{doc.selected.length}）</p>
        {!doc.selected.length && <p className="text-sm">尚未关联子系统。</p>}
        {doc.selected.map(item => <div key={item.id} className="rounded-lg border p-3">{describe(item)}</div>)}
      </div>
      {editable && <>
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
          event.preventDefault(); setSearch(searchInput.trim()); setCursor(undefined); setFeedback('');
        }}>
          <label className="min-w-0 flex-1 space-y-1 text-sm">子系统编号、软件或正式 parkcode
            <Input className="h-9 w-full" value={searchInput} disabled={saving || disabled}
              onChange={event => setSearchInput(event.target.value)} />
          </label>
          <Button type="submit" className="h-9" disabled={saving || disabled}>查询</Button>
          <Button type="button" variant="outline" className="h-9" disabled={saving || disabled}
            onClick={() => { setSearchInput(''); setSearch(''); setCursor(undefined); }}>重置</Button>
        </form>
        <p className="text-sm">待保存选择：{selected.length} 项</p>
        <div className="space-y-2">
          {doc.items.map(item => <label key={item.id} className="flex min-w-0 items-start gap-3 rounded-lg border p-3">
            <Checkbox aria-label={`选择${subsystemIdentity(item)}`} className="mt-1"
              checked={selected.includes(item.id)}
              disabled={locked || !item.id.startsWith('base:') || !!item.missingFields?.length}
              onCheckedChange={checked => {
                setSelection(checked ? [...selected.filter(id => id !== item.id), item.id] : selected.filter(id => id !== item.id));
                setBaseRevision(revision => revision ?? doc.revision);
                setFeedback(''); setSaveError('');
              }} />
            {describe(item)}
          </label>)}
          {!doc.items.length && !query.isFetching && <p className="text-sm">未找到可选的本项目正式档案，请调整查询条件或联系档案维护人员。</p>}
        </div>
        {/* Off-page selections stay visible and removable, including after a failed save. */}
        {selected.filter(id => id.startsWith('base:') && !doc.items.some(item => item.id === id)).map(id =>
          <div key={id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-sm">
            <span>{known.current.get(id) ? subsystemIdentity(known.current.get(id)!) : id}（已选，其他页）</span>
            <Button variant="outline" disabled={locked} onClick={() => {
              setSelection(selected.filter(value => value !== id));
              setBaseRevision(revision => revision ?? doc.revision); setFeedback('');
            }}>取消选择</Button>
          </div>)}
        <div className="flex flex-wrap gap-2">
          {cursor && <Button variant="outline" disabled={saving || disabled || query.isFetching} onClick={() => setCursor(undefined)}>返回首页</Button>}
          {doc.hasMore && <Button variant="outline" disabled={saving || disabled || query.isFetching || !doc.nextCursor} onClick={() => setCursor(doc.nextCursor)}>下一页</Button>}
          <Button disabled={locked || !dirty || !selected.length || conflict} onClick={() => void save()}>{saving ? '正在保存…' : '保存关联'}</Button>
        </div>
        {dirty && !selected.length && <p className="text-sm text-amber-700">关联不能清空，请至少选择一项正式子系统。</p>}
      </>}
      {!(readOnly && readOnlyItems) && <Button variant="outline" disabled={saving || disabled || query.isFetching} onClick={async () => {
        setFeedback('');
        const latest = await query.refetch();
        if (!latest.isError && latest.data) {
          setBaseRevision(latest.data.revision); setConflict(false);
          if (selection) setSaveError('已刷新最新资料，保留了你的选择，请核对后再保存。');
        }
      }}>刷新关联资料</Button>}
    </>}
    {selection !== null && <Button variant="outline" disabled={saving || disabled} onClick={() => {
      setSelection(null); setBaseRevision(undefined); setConflict(false); setFeedback(''); setSaveError('');
    }}>取消未保存选择</Button>}
    {feedback && <p role="status" className="text-sm text-emerald-700">{feedback}</p>}
    {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
  </section>;
}
