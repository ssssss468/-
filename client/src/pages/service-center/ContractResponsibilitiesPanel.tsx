import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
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
  const batches = useResponsibilityBatches({ ...query, projectId, contractNo,
    unassigned: isUnassigned, cursor: batchCursor, pageSize: 20 }, Boolean(contractNo || isUnassigned));
  const originalData = useResponsibilityClause(original?.id, projectId);
  const resetBatches = (): void => { setBatchCursor(undefined); setBatchPrevious([]); };
  const apply = (value: ContractResponsibilityQuery): void => {
    setQuery(value); setCursor(undefined); setPrevious([]); setSelectedNo(''); setUnassigned(false); resetBatches();
  };
  const refresh = async (): Promise<void> => { await contracts.refresh(); await batches.refetch(); };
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
      <div className="contract-filter-actions"><Button onClick={() => apply(draft)}>查询</Button>
        <Button variant="outline" onClick={() => { setDraft({}); apply({}); }}>重置</Button>
        <Button variant="ghost" size="icon" aria-label="刷新合同服务责任" disabled={contracts.isFetching || batches.isFetching}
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
    {contracts.error && <ErrorState error={contracts.error} onRetry={() => void contracts.refresh()} />}
    {saved && <p role="status" className="px-5 pt-3 text-sm text-blue-700">批次服务责任已新增</p>}
    <div className="contract-responsibility-layout">
      <aside className="contract-responsibility-sidebar" aria-label="合同服务责任卡片">
        <div className="contract-list-heading"><h2>合同服务责任</h2><span>{contracts.data?.total ?? '—'} 份合同</span></div>
        <div className="contract-responsibility-list" data-ai-section-type="card-list">
          {contracts.isPending ? <ContractSkeletons /> : contracts.data?.items.map((group: ContractResponsibilityGroup) =>
            <ContractResponsibilityCard key={group.contractNo} group={group}
              selected={!isUnassigned && contractNo === group.contractNo}
              onSelect={() => { setSelectedNo(group.contractNo); setUnassigned(false); resetBatches(); }} />)}
          {!contracts.isPending && !contracts.error && !contracts.data?.items.length && <div className="empty-state"><ShieldCheck />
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
        {contracts.isPending ? <BatchSkeletons /> : contractNo || isUnassigned ? <>
          <div className="contract-batches-heading"><div><h2>{isUnassigned ? '合同待确认的服务责任' : contractNo}</h2>
            <p>批次服务责任 {batches.data?.total ?? '—'} 条</p></div>
            <div className="heading-actions">
              {!isUnassigned && active?.clause && <Button variant="outline" size="sm" onClick={() => setOriginal(active.clause || null)}>条款原文</Button>}
              {!isUnassigned && active && metadata?.responsibilityBatchCreatesEnabled && <Button size="sm"
                disabled={active.clauseCount !== 1 || !active.clause || clauseValue(active.clause, '条款核实状态') === '已停用'}
                title={!active.clause ? '请先明确唯一的合同服务条款' : undefined}
                onClick={() => { setSaved(false); setCreating(active); }}><Plus size={15} />新增批次服务责任</Button>}
            </div>
          </div>
          {readiness && !readiness.startsWith('齐备') && <div className="contract-readiness-note">{readiness}</div>}
          {notes && <section className="contract-service-notes"><h3>其他需要注意的条款</h3><p>{notes}</p></section>}
          {batches.error && <ErrorState error={batches.error} onRetry={() => void batches.refetch()} />}
          <div className="responsibility-batch-list" data-ai-section-type="card-list">
            {batches.isPending ? <BatchSkeletons /> : batches.data?.items.map((row: BusinessRecord) =>
              <ResponsibilityBatchCard key={row.id} row={row} />)}
          </div>
          {!batches.isPending && !batches.error && !batches.data?.items.length && <div className="empty-state">
            <ShieldCheck /><h3>暂无{query.status || query.expiry ? '符合条件的' : ''}批次服务责任</h3>
          </div>}
          {Boolean(batches.data?.total) && <div className="resource-pagination"><span>共 {batches.data?.total} 条</span><div>
            <Button variant="outline" size="sm" disabled={!batchPrevious.length || batches.isFetching} onClick={() => {
              setBatchCursor(batchPrevious.at(-1)); setBatchPrevious((value) => value.slice(0, -1));
            }}>上一页</Button>
            <Button variant="outline" size="sm" disabled={!batches.data?.hasMore || batches.isFetching} onClick={() => {
              setBatchPrevious((value) => [...value, batchCursor]); setBatchCursor(batches.data?.nextCursor);
            }}>下一页</Button>
          </div></div>}
        </> : <div className="empty-state"><ShieldCheck /><h3>请选择合同</h3></div>}
      </div>
    </div>
    {creating && <CreateResponsibilityBatchDialog group={creating} projectId={projectId}
      onClose={() => setCreating(null)} onSaved={() => { setCreating(null); setSaved(true); resetBatches(); }} />}
    <Dialog open={Boolean(original)} onOpenChange={(open: boolean) => { if (!open) setOriginal(null); }}>
      <DialogContent className="business-dialog responsibility-dialog"><DialogHeader>
        <DialogTitle>{clauseValue(original || undefined, '合同号')} 合同服务条款</DialogTitle>
        <DialogDescription className="sr-only">条款原文及关键服务约定</DialogDescription>
      </DialogHeader><div className="responsibility-detail-body">
        {originalData.isPending ? <BatchSkeletons /> : originalData.error ? <ErrorState error={originalData.error} onRetry={() => void originalData.refetch()} /> : <>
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
function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return <div className="empty-state error-state" role="alert"><p>{getApiErrorMessage(error)}</p><Button variant="outline" onClick={onRetry}>重试</Button></div>;
}
function ContractSkeletons() {
  return <>{Array.from({ length: 5 }, (_, i: number) => <div key={i} className="contract-responsibility-card" role="status" aria-label="正在加载合同">
    <Skeleton className="h-5 w-36" /><Skeleton className="mt-4 h-4 w-full" />
    <Skeleton className="mt-3 h-4 w-4/5" /><Skeleton className="mt-3 h-4 w-2/3" />
  </div>)}</>;
}
function BatchSkeletons() {
  return <>{Array.from({ length: 5 }, (_, i: number) => <div key={i} className="responsibility-batch-card" role="status" aria-label="正在加载批次责任">
    <Skeleton className="h-5 w-1/2" /><Skeleton className="mt-4 h-4 w-4/5" />
    <Skeleton className="mt-3 h-4 w-2/3" />
  </div>)}</>;
}
