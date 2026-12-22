import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@client/src/components/ui/button';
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
  const [pendingSubsystemId, setPendingSubsystemId] = useState('');
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [selection, setSelection] = useState<string[] | null>(null);
  const [baseRevision, setBaseRevision] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [saveError, setSaveError] = useState('');
  const [conflict, setConflict] = useState(false);
  const sending = useRef(false);
  const known = useRef(new Map<string, AssociationSubsystem>());
  const consumedCreated = useRef<string | undefined>(undefined);
  const endpoint = `/api/delivery-migrated/delivery/tickets/${ticketId}/subsystem-association`;
  const key = ['subsystem-association', ticketId, '', undefined];
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await http.get<SubsystemAssociationDocument>(endpoint, {
      params: { pageSize: 100 },
    })).data,
    retry: false,
    enabled: !(readOnly && readOnlyItems),
  });
  const doc = readOnly && readOnlyItems ? {
    ticketId, revision: 0, canEdit: false, lockedReason: '当前仅可查看子系统关联。',
    selected: readOnlyItems, items: [], hasMore: false,
  } as SubsystemAssociationDocument : query.data;
  useEffect(() => {
    for (const item of [...(doc?.selected ?? []), ...(doc?.items ?? [])]) known.current.set(item.id, item);
  }, [doc]);
  useEffect(() => {
    if (!createdReference || consumedCreated.current === createdReference || !doc?.canEdit || readOnly) return;
    if (!/^base:rec[a-zA-Z0-9]+$/.test(createdReference)) return;
    consumedCreated.current = createdReference;
    if (createdName && !known.current.has(createdReference)) {
      known.current.set(createdReference, {
        id: createdReference, name: createdName, number: createdName, softwareSystem: '',
        systemSoftware: '', parkcode: null, sourceParkcode: null, productType: '', projectId: '',
        contractId: '', createdAt: new Date().toISOString(), authorizationTime: null,
        carparkCount: null, channelCount: null, address: null,
      });
    }
    setSelection(previous => [...new Set([...(previous ?? doc.selected.map(item => item.id)), createdReference])]);
    setBaseRevision(previous => previous ?? doc.revision);
    setFeedback('正式子系统已创建并选中，请保存关联后回填工单。');
  }, [createdReference, createdName, doc, readOnly]);
  const pending = prepareMode && doc?.canEdit && !doc.selected.length && !doc.hasMore
    ? doc.items.filter(item => !item.missingFields?.length).map(item => item.id) : [];
  const selected = selection ?? (pending.length ? pending : doc?.selected.map(item => item.id) ?? []);
  const findItem = (id: string) => doc?.selected.find(item => item.id === id) ?? doc?.items.find(item => item.id === id) ?? known.current.get(id);
  const countFor = (id: string) => counts[id] ?? String(findItem(id)?.channelCount ?? '');
  const changed = selected.some(id => countFor(id) !== String(findItem(id)?.channelCount ?? ''));
  const dirty = changed || !sameIds(selected, doc?.selected.map(item => item.id) ?? []);
  useExecutionGuard(dirty, saving, onGuardChange);
  const editable = Boolean(doc?.canEdit) && !readOnly;
  const locked = !editable || saving || disabled || query.isFetching || query.isError;
  const describe = (item: AssociationSubsystem) => <div className="min-w-0 space-y-1 text-sm">
    <p className="break-words font-medium">{subsystemIdentity(item)}</p>
    <p className="break-words text-muted-foreground">软件系统：{item.softwareSystem || '待补充'}</p>
    {item.name && item.name !== item.number && <p className="break-words text-muted-foreground">历史记录名称：{item.name}</p>}
    <p className="break-words text-muted-foreground">软件：{item.systemSoftware || '未填写'}</p>
    <p className="break-words">正式 ParkCode：{item.parkcode || '未取得'}</p>
    {item.sourceParkcode && <p className="break-words text-muted-foreground">来源 ParkCode（待核实）：{item.sourceParkcode}</p>}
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
    const entries = selected.map(subsystemId => ({ subsystemId, channelCount: countFor(subsystemId) === '' ? null : Number(countFor(subsystemId)) }));
    for (const entry of entries) {
      const item = findItem(entry.subsystemId);
      if (entry.channelCount === null ? (item?.softwareSystem || item?.productType) === '停车收费系统' :
        !Number.isInteger(entry.channelCount) || entry.channelCount < 1 || entry.channelCount > 1000) {
        setSaveError((item?.name || '子系统') + '：请填写有效通道数（1–1000）'); return;
      }
    }
    sending.current = true;
    setSaving(true); setFeedback(''); setSaveError('');
    try {
      const updated = (await http.put<SubsystemAssociationDocument>(endpoint, {
        revision: baseRevision ?? doc.revision, subsystemIds: selected, counts: entries,
      })).data;
      await cache.cancelQueries({ queryKey: ['subsystem-association', ticketId] });
      cache.setQueryData(['subsystem-association', ticketId, '', undefined], updated);
      setPendingSubsystemId('');
      setCounts({}); setSelection(null); setBaseRevision(undefined); setConflict(false);
      setFeedback(prepareMode ? '子系统关联与正式 ParkCode 已回填工单详情。' : '子系统关联与正式 ParkCode 已保存，可继续原调试流程。');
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
      void query.refetch();
    } finally {
      sending.current = false; setSaving(false);
    }
  }
  return <section aria-label="子系统关联" className="min-w-0 space-y-4 rounded-xl border bg-background p-4 [overflow-wrap:anywhere]">
    <h3 className="font-semibold">关联子系统</h3>
    <p className="text-sm text-muted-foreground">{prepareMode
      ? '请核对关联子系统和通道数。停车收费系统必填，保存后仅用于本工单的设备调试。'
      : '下拉列表仅展示当前关联项目已有的正式子系统。选择后需保存才会生效，本页不修改子系统档案。'}</p>
    {query.isLoading && <p role="status">正在查询子系统资料…</p>}
    {query.isError && <div role="alert" className="space-y-2 text-sm">
      <p className="text-destructive">{getErrorMessage(query.error, '子系统资料查询失败，请重试。查询故障不代表没有档案。')}</p>
      <Button variant="outline" onClick={() => void query.refetch()}>重试查询</Button>
    </div>}
    {doc && <>
      {(!editable || doc.lockedReason) && <p className="text-sm text-muted-foreground">{doc.lockedReason || '当前仅可查看子系统关联。'}</p>}
      {editable && <>
        <div className="space-y-2">
          <label className="block space-y-1 text-sm font-medium" htmlFor={`subsystem-picker-${ticketId}`}>当前关联项目的子系统</label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <select
              id={`subsystem-picker-${ticketId}`}
              className="h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm"
              value={pendingSubsystemId}
              disabled={locked || query.isFetching}
              onChange={event => setPendingSubsystemId(event.target.value)}
            >
              <option value="">请选择子系统</option>
              {doc.items.map(item => (
                <option key={item.id} value={item.id} disabled={!!item.missingFields?.length}>
                  {[item.number, item.name].filter(Boolean).join(' · ')} · ParkCode：{item.parkcode || '未取得'}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              disabled={locked || !pendingSubsystemId || selected.includes(pendingSubsystemId)}
              onClick={() => {
                setSelection([...selected, pendingSubsystemId]);
                setBaseRevision(revision => revision ?? doc.revision);
                setPendingSubsystemId('');
                setFeedback('');
                setSaveError('');
              }}
            >添加关联</Button>
          </div>
          {!doc.items.length && !query.isFetching && <p className="text-sm text-muted-foreground">该项目暂无可关联的正式子系统，请先创建子系统档案。</p>}
        </div>
      </>}
      <div className="space-y-2">
        <p className="text-sm font-medium">{editable ? '待保存关联' : '已保存关联'}（{selected.length}）</p>
        {!selected.length && <p className="text-sm text-muted-foreground">尚未关联子系统。</p>}
        {selected.map(id => {
          const item = doc.selected.find(value => value.id === id) ?? doc.items.find(value => value.id === id) ?? known.current.get(id);
          return <div key={id} className="flex min-w-0 items-start justify-between gap-3 rounded-lg border p-3">
            <div className="min-w-0 flex-1 space-y-2">
              {item ? describe(item) : <span className="text-sm">{id}</span>}
              <label className="block text-sm font-medium">通道数{(item?.softwareSystem || item?.productType) === '停车收费系统' ? ' *' : '（选填）'}
                {editable ? <input className="mt-1 block h-10 w-full rounded-md border px-3" type="number" min={1} max={1000} inputMode="numeric" disabled={locked} value={countFor(id)} onChange={event => {
                  setCounts({ ...counts, [id]: event.target.value }); setBaseRevision(revision => revision ?? doc.revision);
                  setFeedback(''); setSaveError('');
                }} /> : '　' + (countFor(id) || '未填写')}
              </label>
            </div>
            {editable && <Button type="button" variant="outline" className="shrink-0" disabled={locked} onClick={() => {
              setSelection(selected.filter(value => value !== id));
              setBaseRevision(revision => revision ?? doc.revision); setFeedback('');
            }}>移除</Button>}
          </div>;
        })}
      </div>
      {editable && <>
        <div className="flex flex-wrap gap-2">
          <Button disabled={locked || !dirty || !selected.length || conflict} onClick={() => void save()}>
            {saving ? '正在保存…' : '保存关联并回填工单'}
          </Button>
          <Button variant="outline" disabled={saving || disabled || query.isFetching} onClick={async () => {
            setFeedback('');
            const latest = await query.refetch();
            if (!latest.isError && latest.data) {
              setBaseRevision(latest.data.revision); setConflict(false);
              if (selection) setSaveError('已刷新最新资料，保留了你的选择，请核对后再保存。');
            }
          }}>刷新关联资料</Button>
        </div>
        {dirty && !selected.length && <p className="text-sm text-amber-700">关联不能清空，请至少选择一项正式子系统。</p>}
      </>}
    </>}
    {(selection !== null || changed) && <Button variant="outline" disabled={saving || disabled} onClick={() => {
      setCounts({}); setSelection(null); setBaseRevision(undefined); setConflict(false); setFeedback(''); setSaveError('');
    }}>取消未保存选择</Button>}
    {feedback && <p role="status" className="text-sm text-emerald-700">{feedback}</p>}
    {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
  </section>;
}
