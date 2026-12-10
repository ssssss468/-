import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  FileSearch,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import {
  RESPONSIBILITY_TYPES,
  RESPONSIBILITY_STATUSES,
  RESPONSIBILITY_EXPIRIES,
  RESPONSIBILITY_EXPIRY_LABELS,
  type BusinessRecord,
  RESPONSIBILITY_SOURCES,
  type ResponsibilityLedgerQuery,
} from '@shared/api.interface';
import { display } from './RecordEditor';
import { useService } from './service-context';
import ResponsibilityDetail from './ResponsibilityDetail';
import ResponsibilityClausesPanel from './ResponsibilityClausesPanel';

export default function ResponsibilityLedgerPage() {
  const { metadata } = useService();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState<ResponsibilityLedgerQuery>({});
  const [tab, setTab] = useState<'clauses' | 'records'>('records');
  const [clauseName, setClauseName] = useState('');
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const [selected, setSelected] = useState<BusinessRecord | null>(null);
  const update = (patch: Partial<ResponsibilityLedgerQuery>) => {
    setQuery((value) => ({ ...value, ...patch, cursor: undefined }));
    setPrevious([]);
  };
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery((value) => ({
        ...value,
        search: input.trim() || undefined,
        cursor: undefined,
      }));
      setPrevious([]);
    }, 350);
    return () => clearTimeout(timer);
  }, [input]);
  const result = useQuery({
    queryKey: ['responsibility-ledger', query],
    queryFn: () => serviceCenter.responsibilities({ ...query, pageSize: 20 }),
    enabled: metadata.connected && tab === 'records',
  });
  return (
    <div className="business-page">
      <div className="page-heading">
        <h1>服务责任台账</h1>
        <div className="heading-actions">
          {tab === 'records' && result.data?.total !== undefined && (
            <span className="total-count">
              <strong>{result.data.total.toLocaleString()}</strong> 条责任
            </span>
          )}
          <span className="edition-tag">只读</span>
        </div>
      </div>
      <div className="mb-4 flex gap-2" role="tablist" aria-label="服务责任管理">
        <Button role="tab" aria-selected={tab === 'clauses'} variant={tab === 'clauses' ? 'default' : 'outline'}
          onClick={() => setTab('clauses')}>合同服务条款</Button>
        <Button role="tab" aria-selected={tab === 'records'} variant={tab === 'records' ? 'default' : 'outline'}
          onClick={() => setTab('records')}>批次服务责任</Button>
      </div>
      {tab === 'clauses' ? <ResponsibilityClausesPanel onBatches={(clause) => {
        setClauseName(clause.name); setInput(''); setQuery({ clauseId: clause.id });
        setPrevious([]); setTab('records');
      }} /> : <section className="directory-surface">
        {query.clauseId && <div className="directory-toolbar"><span>条款：{clauseName}</span>
          <Button variant="ghost" onClick={() => { update({ clauseId: undefined }); setClauseName(''); }}>查看全部责任</Button></div>}
        <div className="directory-toolbar ledger-toolbar">
          <div className="search-box">
            <Search size={17} />
            <Input
              aria-label="搜索服务责任"
              placeholder="搜索责任名称、合同号…"
              value={input}
              onChange={(event) => setInput(event.target.value)}
            />
          </div>
          <div className="toolbar-right">
            <LedgerSelect label="记录来源" value={query.recordSource} options={RESPONSIBILITY_SOURCES}
              onChange={(recordSource) => update({ recordSource })} />
            <LedgerSelect
              label="责任类型"
              value={query.type}
              options={RESPONSIBILITY_TYPES}
              onChange={(type) => update({ type })}
            />
            <LedgerSelect
              label="责任状态"
              value={query.status}
              options={RESPONSIBILITY_STATUSES}
              onChange={(status) => update({ status })}
            />
            <LedgerSelect
              label="核实状态"
              value={query.verification}
              options={['待核实', '已核实']}
              onChange={(verification) => update({ verification })}
            />
            <Select
              value={query.expiry || '__all'}
              onValueChange={(value) =>
                update({
                  expiry: RESPONSIBILITY_EXPIRIES.find((key) => key === value),
                })
              }
            >
              <SelectTrigger className="status-select" aria-label="筛选有效期">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">全部有效期</SelectItem>
                {RESPONSIBILITY_EXPIRIES.map((key) => (
                  <SelectItem key={key} value={key}>
                    {RESPONSIBILITY_EXPIRY_LABELS[key]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="ghost"
              size="icon"
              aria-label="刷新服务责任"
              disabled={result.isFetching}
              onClick={() => result.refetch()}
            >
              <RefreshCw size={17} />
            </Button>
          </div>
        </div>
        {query.expiry && (
          <p className="ledger-filter-note">
            按服务结束日期筛选，含到期当日；责任是否生效以责任状态及核实结果为准。
          </p>
        )}
        <div className="resource-table-scroll">
          <table className="ledger-table" aria-label="全局服务责任清单">
            <thead>
              <tr>
                {[
                  '服务责任',
                  '合同／批次',
                  '服务内容',
                  '服务有效期',
                  '责任状态',
                  '责任承担／执行',
                  '核实状态',
                  '',
                ].map((title, index) => (
                  <th key={title || index}>{title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {result.data?.items.map((row) => (
                <tr key={row.id}>
                  <td>
                    <button
                      className="ledger-name"
                      onClick={() => setSelected(row)}
                    >
                      {row.name || '未命名责任'}
                    </button>
                    <small>
                      {display(row, '服务责任编号')} ·{' '}
                      {display(row, '责任类型')}
                      <small>{display(row, '记录来源')}</small>
                    </small>
                  </td>
                  <td>{display(row, '合同号')}<small>{display(row, '批次号')}</small></td>
                  <td>{display(row, '包含服务')}</td>
                  <td className="ledger-dates">
                    {display(row, '服务开始日期')}
                    <small>至 {display(row, '服务结束日期')}</small>
                  </td>
                  <td>
                    <span
                      className={
                        'status-pill ' +
                        (display(row, '责任状态') === '服务中'
                          ? 'active'
                          : display(row, '责任状态').includes('核实')
                            ? 'pending'
                            : 'inactive')
                      }
                    >
                      {display(row, '责任状态')}
                    </span>
                  </td>
                  <td>
                    {display(row, '我方责任口径')}
                    <small>{display(row, '实际执行方式')}</small>
                  </td>
                  <td>{display(row, '资料核实状态')}</td>
                  <td>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelected(row)}
                      aria-label={
                        '查看服务责任 ' + display(row, '服务责任编号')
                      }
                    >
                      查看
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {result.isFetching && !result.data && (
          <div className="space-y-3 p-5" role="status" aria-label="正在查询服务责任">
            {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-10 animate-pulse rounded bg-slate-100" />)}
          </div>
        )}
        {result.error && (
          <div className="empty-state error-state">
            <FileSearch />
            <h3>服务责任暂时无法加载</h3>
            <p>{getApiErrorMessage(result.error)}</p>
            <Button variant="outline" onClick={() => result.refetch()}>
              重试
            </Button>
          </div>
        )}
        {!result.error && !result.isFetching && !result.data?.items.length && (
          <div className="empty-state">
            <FileSearch />
            <h3>
              {metadata.connected ? '暂无匹配的服务责任' : '等待连接服务资料'}
            </h3>
          </div>
        )}
        <div className="directory-pagination">
          <span>
            {result.data?.total !== undefined
              ? '共 ' + result.data.total.toLocaleString() + ' 条 · '
              : ''}
            第 {previous.length + 1} 页
          </span>
          <div>
            <Button
              variant="outline"
              disabled={!previous.length || result.isFetching}
              onClick={() => {
                setQuery((value) => ({
                  ...value,
                  cursor: previous[previous.length - 1],
                }));
                setPrevious((value) => value.slice(0, -1));
              }}
            >
              <ChevronLeft size={16} />
              上一页
            </Button>
            <Button
              variant="outline"
              disabled={!result.data?.hasMore || result.isFetching}
              onClick={() => {
                setPrevious((value) => [...value, query.cursor]);
                setQuery((value) => ({
                  ...value,
                  cursor: result.data.nextCursor,
                }));
              }}
            >
              下一页
              <ChevronRight size={16} />
            </Button>
          </div>
        </div>
      </section>}
      <ResponsibilityDetail
        selected={selected}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
function LedgerSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value?: string;
  options: readonly string[];
  onChange: (value?: string) => void;
}) {
  return (
    <Select
      value={value || '__all'}
      onValueChange={(value) => onChange(value === '__all' ? undefined : value)}
    >
      <SelectTrigger className="status-select" aria-label={'筛选' + label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__all">全部{label}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
