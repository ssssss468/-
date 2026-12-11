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
      <div className="contract-responsibility-type">{clauseValue(clause, '合同类型')}</div>
      <dl className="contract-responsibility-facts">
        <Fact label="起算依据" value={clauseValue(clause, '起算规则')} wide />
        <Fact label="设备周期" value={clauseValue(clause, '服务周期说明')} wide />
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

export function ResponsibilityBatchCard({ row, unassigned, onDetail }: {
  row: BusinessRecord; unassigned: boolean; onDetail: () => void;
}) {
  const start: string = clauseValue(row, '服务开始日期');
  const end: string = clauseValue(row, '服务结束日期');
  const source: string = clauseValue(row, '记录来源');
  const status: string = clauseValue(row, '责任状态') || '状态待核实';
  return <article className="responsibility-batch-card" aria-label={row.name || '批次服务责任'}>
    <div className="responsibility-batch-heading"><div>
      <h3>{row.name || clauseValue(row, '责任类型') || '服务责任'}</h3>
      <div className="responsibility-batch-tags">
        {clauseValue(row, '批次号') && <span>批次 {clauseValue(row, '批次号')}</span>}
        {source && <span className={source === '历史资料待核实' ? 'source-pending' : ''}>{source}</span>}
      </div>
    </div><div className="heading-actions">
      <span className={'status-pill ' + (status === '服务中' ? 'active' : status.includes('核实') ? 'pending' : 'inactive')}>{status}</span>
      <Button variant="ghost" size="sm" onClick={onDetail} aria-label={'查看责任详情 ' + row.name}>查看</Button>
    </div></div>
    <dl className="responsibility-batch-facts">
      <Fact label={source === '历史资料待核实' ? '历史服务期间' : '服务期间'} value={start || end ? `${start || '待补充'} 至 ${end || '待补充'}` : '日期待核实'} wide />
      <Fact label="责任类型" value={clauseValue(row, '责任类型')} />
      <Fact label="我方责任" value={clauseValue(row, '我方责任口径')} />
      <Fact label="触发事件" value={clauseValue(row, '触发类型')} />
      <Fact label="触发日期" value={clauseValue(row, '触发日期')} />
      <Fact label="执行方式" value={clauseValue(row, '实际执行方式')} />
      <Fact label="执行服务商" value={clauseValue(row, '执行服务商')} />
      <Fact label="覆盖范围" value={clauseValue(row, '覆盖范围说明')} wide />
      {unassigned && <Fact label="原合同记录" value={clauseValue(row, '合同号')} wide />}
    </dl>
  </article>;
}
