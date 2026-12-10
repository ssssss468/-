import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import type { BusinessRecord } from '@shared/api.interface';
import { display } from './RecordEditor';
import { useService } from './service-context';

export default function ResponsibilityClausesPanel({ onBatches }: {
  onBatches: (clause: BusinessRecord) => void;
}) {
  const { metadata } = useService();
  const [search, setSearch] = useState('');
  const [input, setInput] = useState('');
  const [cursor, setCursor] = useState<string | undefined>();
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const [selected, setSelected] = useState<BusinessRecord | null>(null);
  const result = useQuery({ queryKey: ['responsibility-clauses', search, cursor],
    queryFn: () => serviceCenter.responsibilityClauses({ search, cursor, pageSize: 20 }), enabled: metadata.connected });
  return <section className="directory-surface">
    <form className="directory-toolbar" onSubmit={(event) => {
      event.preventDefault(); setSearch(input.trim()); setCursor(undefined); setPrevious([]);
    }}>
      <Input aria-label="搜索合同服务条款" placeholder="条款名称、合同号" value={input}
        onChange={(event) => setInput(event.target.value)} className="max-w-sm" />
      <Button variant="outline" type="submit">查询</Button>
      <Button variant="ghost" type="button" onClick={() => result.refetch()}>刷新</Button>
    </form>
    <div className="resource-table-scroll">
      <table className="ledger-table" aria-label="合同服务条款清单"><thead><tr>
        {['合同服务条款', '合同号', '责任类型／包型', '起算约定', '服务周期', '核实状态', ''].map((v) => <th key={v}>{v}</th>)}
      </tr></thead><tbody>
        {result.isPending && Array.from({ length: 4 }, (_, i) => <tr key={i} aria-label="正在加载条款">
          {Array.from({ length: 7 }, (_, j) => <td key={j}><div className="h-5 w-24 animate-pulse rounded bg-slate-100" /></td>)}
        </tr>)}
        {result.data?.items.map((row: BusinessRecord) => <tr key={row.id}>
          <td><button className="ledger-name" onClick={() => setSelected(row)}>{row.name}</button><small>{display(row, '条款版本')}</small></td>
          <td>{display(row, '合同号')}</td>
          <td>{display(row, '责任类型')}<small>{display(row, '服务包型')}</small></td>
          <td>{display(row, '起算事件')}<small>{display(row, '起算依据')}</small></td>
          <td>{display(row, '服务周期说明')}<small>{row.values['服务周期月数'] ? `${row.values['服务周期月数']}个月` : ''}</small></td>
          <td>{display(row, '条款核实状态')}</td>
          <td><Button size="sm" variant="ghost" onClick={() => onBatches(row)}>查看批次责任</Button></td>
        </tr>)}
      </tbody></table>
    </div>
    {result.error && <div className="empty-state error-state"><p>{getApiErrorMessage(result.error)}</p>
      <Button onClick={() => result.refetch()}>重试</Button></div>}
    {!result.isPending && !result.error && !result.data?.items.length && <div className="empty-state">
      <h3>暂无合同服务条款</h3><p>合同条款核实登记后，按真实业务事件分批形成服务责任。</p>
    </div>}
    <div className="directory-pagination"><span>第 {previous.length + 1} 页</span><div>
      <Button variant="outline" disabled={!previous.length || result.isFetching} onClick={() => {
        setCursor(previous[previous.length - 1]); setPrevious((v) => v.slice(0, -1));
      }}>上一页</Button>
      <Button variant="outline" disabled={!result.data?.hasMore || result.isFetching} onClick={() => {
        setPrevious((v) => [...v, cursor]); setCursor(result.data?.nextCursor);
      }}>下一页</Button>
    </div></div>
    {selected && <Dialog open onOpenChange={(open) => { if (!open) setSelected(null); }}>
      <DialogContent className="business-dialog responsibility-dialog"><DialogHeader>
        <DialogTitle>{selected.name}</DialogTitle><DialogDescription className="sr-only">合同服务条款详情</DialogDescription>
      </DialogHeader><div className="responsibility-detail-body"><dl className="details-grid">
        {['合同号', '责任类型', '条款版本', '条款核实状态', '起算事件', '起算依据', '服务包型', '服务方式',
          '服务周期月数', '约定开始日期', '约定结束日期'].map((key: string) => <div key={key}><dt>{key}</dt><dd>{display(selected, key)}</dd></div>)}
      </dl>{['条款依据', '起算规则', '服务周期说明', '覆盖范围说明', '包含服务', '不包含事项', '费用边界',
        '服务要求', '周期服务要求', '变更说明及依据'].map((key: string) => <div className="responsibility-detail-field" key={key}>
        <h3>{key}</h3><p>{display(selected, key)}</p></div>)}</div>
        <Button variant="outline" onClick={() => { onBatches(selected); setSelected(null); }}>查看该条款的批次责任</Button>
      </DialogContent>
    </Dialog>}
  </section>;
}
