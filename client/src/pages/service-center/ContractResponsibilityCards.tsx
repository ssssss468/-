import { Button } from '@/components/ui/button';
import type { BusinessRecord, ContractResponsibilityGroup } from '@shared/api.interface';
import { display } from './RecordEditor';

export function clauseValue(row: BusinessRecord | undefined, key: string): string {
  if (!row) return '';
  const value: string = display(row, key);
  return value === '—' ? '' : value;
}

export function ContractResponsibilityCard({ group, selected, onSelect }: {
  group: ContractResponsibilityGroup; selected: boolean; onSelect: () => void;
}) {
  const clause: BusinessRecord | undefined = group.clause;
  const status: string = clauseValue(clause, '条款核实状态');
  return <article className={'contract-responsibility-card' + (selected ? ' selected' : '')}
    aria-label={'合同 ' + group.contractNo + ' 服务责任'}>
    <div className="contract-responsibility-card-heading">
      <Button variant="ghost" aria-pressed={selected} onClick={onSelect}
        aria-label={'选择合同 ' + group.contractNo}>{group.contractNo}</Button>
      <span className={'status-pill ' + (status === '已核实' ? 'active' : 'pending')}>
        {group.clauseCount > 1 ? '条款重复待核' : status || '条款未建档'}
      </span>
    </div>
    {clause && <>
      <div className="contract-responsibility-type">{[clauseValue(clause, '合同类型'), clauseValue(clause, '服务责任类型')].filter(Boolean).join(' · ')}</div>
      <dl className="contract-responsibility-facts">
        <Fact label="起算依据" value={clauseValue(clause, '起算规则')} />
        <Fact label="设备周期" value={clauseValue(clause, '服务周期说明')} />
        <Fact label="服务方式" value={clauseValue(clause, '服务方式')} />
        <Fact label="包型" value={clauseValue(clause, '服务包型')} />
      </dl>
      {clauseValue(clause, '服务要求') && <p className="contract-responsibility-notes"
        title={clauseValue(clause, '服务要求')}>{clauseValue(clause, '服务要求')}</p>}
    </>}
    <div className="contract-responsibility-counts"><span>{group.batchCount} 条批次责任</span>
      {group.activeCount > 0 && <span className="text-blue-700">服务中 {group.activeCount}</span>}
      {group.pendingCount > 0 && <span className="text-amber-700">待核实 {group.pendingCount}</span>}
    </div>
  </article>;
}

export function Fact({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return value ? <div className={wide ? 'wide' : undefined}><dt>{label}</dt><dd>{value}</dd></div> : null;
}

export function ResponsibilityBatchCard({ row, onOpenOutbound }: { row: BusinessRecord; onOpenOutbound?: (number: string) => void }) {
  const start: string = clauseValue(row, '服务开始日期');
  const end: string = clauseValue(row, '服务结束日期');
  const source: string = clauseValue(row, '记录来源');
  const outboundNo = clauseValue(row, '出库单号').trim();
  return <article className="responsibility-batch-card" aria-label="批次服务责任">
    <div className="responsibility-batch-heading"><div>
      <h3>批次服务责任</h3>
      <div className="responsibility-batch-tags">
        {source === '历史资料待核实' && <span className="source-pending">历史资料待核实</span>}
      </div>
    </div></div>
    <dl className="responsibility-batch-facts">
      <Fact label="合同号" value={clauseValue(row, '合同号') || '待确认'} />
      <Fact label="起算规则" value={clauseValue(row, '起算规则') || '待核实'} />
      {outboundNo && onOpenOutbound ? <div className="wide">
        <dt>出库单号</dt>
        <dd><button type="button" className="text-blue-700 underline" onClick={() => onOpenOutbound(outboundNo)}>{outboundNo}</button></dd>
      </div> : <Fact label="出库单号" value={outboundNo} wide />}
      <Fact label="开始时间" value={start || '待补充'} />
      <Fact label="结束时间" value={end || '待补充'} />
    </dl>
  </article>;
}
