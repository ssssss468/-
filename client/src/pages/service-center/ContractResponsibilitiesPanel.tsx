import { useEffect, useState } from 'react';
import { hashKey, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle, ChevronLeft, ChevronRight, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/api-error';
import {
  CLAUSE_VERIFICATION_STATUSES, RESPONSIBILITY_EXPIRIES, RESPONSIBILITY_EXPIRY_LABELS,
  RESPONSIBILITY_STATUSES, RESPONSIBILITY_TYPES, RESPONSIBILITY_SOURCES, SERVICE_CONTRACT_TYPES,
  type BusinessRecord, type ContractResponsibilityGroup, type ContractResponsibilityQuery,
} from '@shared/api.interface';
import { useService } from './service-context';
import { clauseValue, ContractResponsibilityCard, Fact, ResponsibilityBatchCard } from './ContractResponsibilityCards';
import { useResponsibilityBatches, useResponsibilityClause, useResponsibilityContracts } from './use-contract-responsibilities';
import './contract-responsibilities.css';
import { ContractOutbounds, OutboundDetails } from './ResponsibilityOutbounds';
import CreateResponsibilityBatchDialog from './CreateResponsibilityBatchDialog';

export default function ContractResponsibilitiesPanel({ projectId }: { projectId?: string }) {
  const { metadata } = useService();
  const [draft, setDraft] = useState<ContractResponsibilityQuery>({});
  const [query, setQuery] = useState<ContractResponsibilityQuery>({});
  const [cursor, setCursor] = useState<string | undefined>();
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const [selectedNo, setSelectedNo] = useState('');
  const [unassigned, setUnassigned] = useState(false);
  const [batchCursor, setBatchCursor] = useState<string | undefined>();
  const [batchPrevious, setBatchPrevious] = useState<(string | undefined)[]>([]);
  const [original, setOriginal] = useState<BusinessRecord | null>(null);
  const [creating, setCreating] = useState<ContractResponsibilityGroup | null>(null);
  const [saved, setSaved] = useState<boolean>(false);
  const [moreFilters, setMoreFilters] = useState(false);
  const contracts = useResponsibilityContracts({ ...query, projectId, cursor, pageSize: 12 },
    Boolean(projectId || metadata?.connected));
  const active: ContractResponsibilityGroup | undefined = contracts.data?.items
    .find((row: ContractResponsibilityGroup) => row.contractNo === selectedNo) ?? contracts.data?.items[0];
  const isUnassigned: boolean = Boolean((unassigned || !active) && contracts.data?.unassignedCount);
  const contractNo: string | undefined = isUnassigned ? undefined : active?.contractNo;
  const [outbound, setOutbound] = useState<{ contractNo: string; number: string } | null>(null);
  const openOutbound = (number: string) => { if (contractNo) setOutbound({ contractNo, number }); };
  const batches = useResponsibilityBatches({ ...query, projectId, contractNo,
    unassigned: isUnassigned, cursor: batchCursor, pageSize: 20 }, Boolean(contractNo || isUnassigned));
  const originalData = useResponsibilityClause(original?.id, projectId);
  const resetBatches = (): void => { setBatchCursor(undefined); setBatchPrevious([]); };
  const client = useQueryClient();
  const updatedAt = contracts.data?.snapshotUpdatedAt;
  useEffect(() => {
    if (updatedAt) void client.invalidateQueries({ queryKey: ['responsibility-contract-batches'] });
  }, [client, updatedAt]);
  const [submitted, setSubmitted] = useState(false);
  const connected = Boolean(projectId || metadata?.connected);
  const searching = (contracts.isFetching || contracts.isPaused) && !contracts.data;
  const loadingBatches = batches.isFetching || batches.isPaused || batches.isPending;
  const filtered = Object.values(query).some(Boolean);
  const refresh = async (): Promise<void> => {
    setSaved(false);
    await Promise.all([contracts.refresh(), client.invalidateQueries({ queryKey: ['responsibility-contract-outbounds'] })]);
  };
  const apply = (value: ContractResponsibilityQuery): void => {
    if (!connected || searching) return;
    setSubmitted(true);
    setSaved(false);
    if (!cursor && hashKey([query]) === hashKey([value])) void contracts.refetch();
    setQuery(value); setCursor(undefined); setPrevious([]); setSelectedNo(''); setUnassigned(false); resetBatches();
  };

  const notes: string = isUnassigned ? '' : clauseValue(active?.clause, '服务要求');
  const readiness: string = isUnassigned ? '' : clauseValue(active?.clause, '数据齐备情况');
  return <section className="directory-surface contract-responsibilities">
    <div className="contract-responsibility-filters">
      <label className="contract-search">合同号／批次关键字<Input aria-label="合同号或批次关键字" value={draft.search || ''}
        onChange={(event) => setDraft((value: ContractResponsibilityQuery) => ({ ...value, search: event.target.value }))}
        onKeyDown={(event) => { if (event.key === 'Enter') apply(draft); }} placeholder="输入关键字" /></label>
      <Filter label="合同类型" value={draft.contractType} options={SERVICE_CONTRACT_TYPES}
        onChange={(contractType: string | undefined) => setDraft((value: ContractResponsibilityQuery) => ({ ...value, contractType }))} />
      <Filter label="条款状态" value={draft.clauseStatus} options={CLAUSE_VERIFICATION_STATUSES}
        onChange={(clauseStatus: string | undefined) => setDraft((value: ContractResponsibilityQuery) => ({ ...value, clauseStatus }))} />
      <Filter label="责任状态" value={draft.status} options={RESPONSIBILITY_STATUSES}
        onChange={(status: string | undefined) => setDraft((value: ContractResponsibilityQuery) => ({ ...value, status }))} />
      <Filter label="服务到期" value={draft.expiry} options={RESPONSIBILITY_EXPIRIES} labels={RESPONSIBILITY_EXPIRY_LABELS}
        onChange={(expiry: string | undefined) => setDraft((value: ContractResponsibilityQuery) => ({ ...value,
          expiry: RESPONSIBILITY_EXPIRIES.find((key) => key === expiry) }))} />
      <div className="contract-filter-actions"><Button disabled={!connected || searching} onClick={() => apply(draft)}>
        {searching && <LoaderCircle className="animate-spin" size={15} />}{searching ? (contracts.isPaused ? '等待联网' : '查询中') : '查询'}
      </Button>
        <Button variant="outline" disabled={!connected || searching} onClick={() => { setDraft({}); apply({}); }}>重置</Button>
        <Button variant="ghost" size="icon" aria-label="刷新合同服务责任" disabled={!connected || searching || batches.isFetching}
          onClick={() => void refresh()}><RefreshCw size={16} /></Button>
        <Button variant="ghost" aria-expanded={moreFilters} onClick={() => setMoreFilters(!moreFilters)}>更多筛选</Button>
      </div>
      {moreFilters && <>
        <Filter label="批次责任类型" value={draft.type} options={RESPONSIBILITY_TYPES}
          onChange={(type: string | undefined) => setDraft((value: ContractResponsibilityQuery) => ({ ...value, type }))} />
        <Filter label="批次记录来源" value={draft.recordSource} options={RESPONSIBILITY_SOURCES}
          onChange={(recordSource: string | undefined) => setDraft((value: ContractResponsibilityQuery) => ({ ...value, recordSource }))} />
        <Filter label="批次核实状态" value={draft.verification} options={['已核实', '待核实']}
          onChange={(verification: string | undefined) => setDraft((value: ContractResponsibilityQuery) => ({ ...value, verification }))} />
      </>}
    </div>

    {saved && <p role="status" className="px-5 pt-3 text-sm text-blue-700">批次服务责任已新增</p>}
    {contracts.data?.snapshotStatus === "refreshing" && <p role="status" className="px-5 pt-3 text-sm text-blue-700">正在后台刷新，当前显示上一次完整结果。</p>}
    {contracts.data?.snapshotStatus === "failed" && contracts.data.snapshotUpdatedAt && <p role="status" className="px-5 pt-3 text-sm text-amber-700">刷新失败，当前显示上一次完整结果。</p>}
    {contracts.error && contracts.data && <p role="status" className="px-5 pt-3 text-sm text-amber-700">暂时无法查询，当前显示上一次结果。</p>}
    {!connected ? <div role="alert" className="empty-state"><h3>数据源未连接，暂时无法查询服务责任</h3></div>
      : searching || contracts.isPending ? <Progress paused={contracts.isPaused} label={cursor ? '正在加载合同列表' : submitted || contracts.data ? '正在查询合同服务责任' : '正在加载服务责任台账'} />
      : contracts.error && !contracts.data ? <ErrorState title="合同查询失败" error={contracts.error} onRetry={() => void refresh()} />
      : contracts.data?.snapshotStatus === "preparing" ? <Progress paused={contracts.isPaused} label="正在后台准备首份服务责任索引" />
      : contracts.data?.snapshotStatus === "failed" && !contracts.data.snapshotUpdatedAt ? <div role="status" className="empty-state"><h3>服务责任索引暂未准备完成</h3><Button variant="outline" onClick={() => void refresh()}>重试</Button></div>
      : !active && !isUnassigned ? <div role="status" className="empty-state">
        <ShieldCheck /><h3>{filtered ? '未查到符合条件的合同' : projectId ? '该项目暂无合同服务责任' : '暂无合同服务责任'}</h3>
        {filtered && <Button variant="outline" onClick={() => { setDraft({}); apply({}); }}>清空筛选</Button>}
        {previous.length > 0 && <Button variant="outline" onClick={() => apply(query)}>返回首页</Button>}
      </div> :
    <div className="contract-responsibility-layout">
      <aside className="contract-responsibility-sidebar" aria-label="合同服务责任卡片">
        <div className="contract-list-heading"><h2>合同服务责任</h2><span>{contracts.data?.total ?? '—'} 份合同</span></div>
        <div className="contract-responsibility-list" data-ai-section-type="card-list">
          {contracts.data?.items.map((group: ContractResponsibilityGroup) =>
            <ContractResponsibilityCard key={group.contractNo} group={group}
              selected={!isUnassigned && contractNo === group.contractNo}
              onSelect={() => { setSelectedNo(group.contractNo); setUnassigned(false); resetBatches(); }} />)}
          {!contracts.data?.items.length && <div className="empty-state"><ShieldCheck />
            <h3>暂无符合条件的合同</h3></div>}
        </div>
        {Boolean(contracts.data?.unassignedCount) && <Button variant="outline" className="unassigned-responsibilities"
          aria-pressed={isUnassigned} onClick={() => { setUnassigned(true); resetBatches(); }}>
          合同待确认 · {contracts.data?.unassignedCount} 条责任</Button>}
        <div className="contract-list-pagination">
          <Button variant="ghost" size="icon" aria-label="上一页合同" disabled={!previous.length || contracts.isFetching}
            onClick={() => { setCursor(previous.at(-1)); setPrevious((value) => value.slice(0, -1)); setSelectedNo(''); resetBatches(); }}><ChevronLeft size={16} /></Button>
          <span>第 {previous.length + 1} 页</span>
          <Button variant="ghost" size="icon" aria-label="下一页合同" disabled={!contracts.data?.hasMore || contracts.isFetching}
            onClick={() => { setPrevious((value) => [...value, cursor]); setCursor(contracts.data?.nextCursor); setSelectedNo(''); resetBatches(); }}><ChevronRight size={16} /></Button>
        </div>
      </aside>
      <div className="contract-responsibility-detail" aria-live="polite">
          <div className="contract-batches-heading"><div><h2>{isUnassigned ? '合同待确认的服务责任' : contractNo}</h2>
            <p>批次服务责任{!loadingBatches && !batches.error && batches.data ? ' ' + batches.data.total + ' 条' : ''}</p></div>
            <div className="heading-actions">
              {!isUnassigned && active?.clause && <Button variant="outline" size="sm" onClick={() => setOriginal(active.clause || null)}>条款原文</Button>}
              {!isUnassigned && active && metadata?.responsibilityBatchCreatesEnabled && <Button size="sm"
                disabled={loadingBatches || Boolean(batches.error) || active.clauseCount !== 1 || !active.clause || clauseValue(active.clause, '条款核实状态') === '已停用'}
                title={!active.clause ? '请先明确唯一的合同服务条款' : undefined}
                onClick={() => { setSaved(false); setCreating(active); }}><Plus size={15} />新增批次服务责任</Button>}
            </div>
          </div>
          {readiness && !readiness.startsWith('齐备') && <div className="contract-readiness-note">{readiness}</div>}
          {notes && <section className="contract-service-notes"><h3>其他需要注意的条款</h3><p>{notes}</p></section>}
          {contractNo && <ContractOutbounds key={contractNo} contractNo={contractNo} registered={active?.registeredOutboundNumbers} onSelect={openOutbound} />}
          {loadingBatches ? <Progress paused={batches.isPaused} label="正在查询批次服务责任" />
            : batches.error ? <ErrorState title="批次查询失败" error={batches.error} onRetry={() => void batches.refetch()} />
            : <>
          <div className="responsibility-batch-list" data-ai-section-type="card-list">
            {batches.data?.items.map((row: BusinessRecord) =>
              <ResponsibilityBatchCard key={row.id} row={row} showContract={!contractNo} onOpenOutbound={contractNo ? openOutbound : undefined} />)}
          </div>
          {!batches.data?.items.length && <div className="empty-state">
            <ShieldCheck /><h3>{filtered ? '未查到符合条件的批次责任' : '该合同暂无批次服务责任'}</h3>
          </div>}
          {Boolean(batches.data?.total) && <div className="resource-pagination"><span>共 {batches.data?.total} 条</span><div>
            <Button variant="outline" size="sm" disabled={!batchPrevious.length || batches.isFetching} onClick={() => {
              setBatchCursor(batchPrevious.at(-1)); setBatchPrevious((value) => value.slice(0, -1));
            }}>上一页</Button>
            <Button variant="outline" size="sm" disabled={!batches.data?.hasMore || batches.isFetching} onClick={() => {
              setBatchPrevious((value) => [...value, batchCursor]); setBatchCursor(batches.data?.nextCursor);
            }}>下一页</Button>
          </div></div>}
          </>}
      </div>
    </div>}
    {outbound && contractNo === outbound.contractNo && <OutboundDetails outboundNo={outbound.number} onClose={() => setOutbound(null)} />}
    {creating && <CreateResponsibilityBatchDialog group={creating} projectId={projectId}
      onClose={() => setCreating(null)} onSaved={() => { setCreating(null); setSaved(true); resetBatches(); }} />}
    <Dialog open={Boolean(original)} onOpenChange={(open: boolean) => { if (!open) setOriginal(null); }}>
      <DialogContent className="business-dialog responsibility-dialog"><DialogHeader>
        <DialogTitle>{clauseValue(original || undefined, '合同号')} 合同服务条款</DialogTitle>
        <DialogDescription className="sr-only">条款原文及关键服务约定</DialogDescription>
      </DialogHeader><div className="responsibility-detail-body">
        {originalData.isPending ? <Progress paused={originalData.isPaused} label="正在加载条款原文" /> : originalData.error ? <ErrorState error={originalData.error} onRetry={() => void originalData.refetch()} /> : <>
          <dl className="details-grid"><Fact label="合同类型" value={clauseValue(originalData.data, '合同类型')} />
            <Fact label="服务责任类型" value={clauseValue(originalData.data, '服务责任类型')} />
            <Fact label="起算依据" value={clauseValue(originalData.data, '起算规则')} />
            <Fact label="周期" value={clauseValue(originalData.data, '服务周期说明')} />
            <Fact label="服务方式" value={clauseValue(originalData.data, '服务方式')} />
            <Fact label="包型" value={clauseValue(originalData.data, '服务包型')} /></dl>
          {['条款依据', '服务要求'].map((key: string) => clauseValue(originalData.data, key) && <section key={key} className="responsibility-detail-field">
            <h3>{key === '条款依据' ? '条款原文' : '其他需要注意的条款'}</h3><p>{clauseValue(originalData.data, key)}</p>
          </section>)}
        </>}
      </div></DialogContent>
    </Dialog>
  </section>;
}

function Filter({ label, value, options, labels, onChange }: {
  label: string; value?: string; options: readonly string[]; labels?: Record<string, string>;
  onChange: (value: string | undefined) => void;
}) {
  return <label>{label}<Select value={value || 'all'} onValueChange={(next: string) => onChange(next === 'all' ? undefined : next)}>
    <SelectTrigger aria-label={label}><SelectValue placeholder="全部" /></SelectTrigger>
    <SelectContent><SelectItem value="all">全部</SelectItem>{options.map((option: string) =>
      <SelectItem key={option} value={option}>{labels?.[option] || option}</SelectItem>)}</SelectContent>
  </Select></label>;
}
function ErrorState({ title = '条款加载失败', error, onRetry }: { title?: string; error: unknown; onRetry: () => void }) {
  return <div className="empty-state error-state" role="alert"><h3>{title}</h3><p>{getApiErrorMessage(error)}</p><Button variant="outline" onClick={onRetry}>重试</Button></div>;
}
function Progress({ label, paused }: { label: string; paused: boolean }) {
  return <div role="status" className="flex min-h-64 flex-col items-center justify-center gap-4 px-5 text-sm text-blue-700">
    {paused ? '网络连接已断开，恢复后将继续查询' : <>
      <div className="flex items-center gap-2"><LoaderCircle size={18} className="animate-spin" />{label}…</div>
      <Skeleton className="h-1 w-44 bg-blue-100" />
    </>}
  </div>;
}
