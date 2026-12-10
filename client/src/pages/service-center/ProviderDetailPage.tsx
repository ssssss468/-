import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { serviceCenter } from '@/api';
import { getApiErrorMessage } from '@/lib/api-error';
import type { BusinessRecord, EntityKey } from '@shared/api.interface';
import { useService } from './service-context';
import RecordEditor, { display } from './RecordEditor';
import DispatchOwner from './DispatchOwner';

function ProviderRelations({ provider, kind }: { provider: BusinessRecord; kind: 'staff' | 'projects' }) {
  const { metadata, demo, version, changed } = useService();
  const [cursor, setCursor] = useState<string | undefined>();
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const [input, setInput] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const canWrite = metadata.writesEnabled && !metadata.entities.find(item => item.key === 'providers')?.readOnly;
  const rows = useQuery({
    queryKey: ['provider-relations', provider.id, kind, demo, cursor, search, version],
    queryFn: () => serviceCenter.list(kind, { providerId: provider.id, demo, cursor, search, pageSize: 20 }),
    enabled: metadata.connected,
  });
  const setDefault = async (person: BusinessRecord) => {
    if (busy) return;
    setBusy(person.id); setError('');
    try {
      await serviceCenter.save('providers', {
        values: { 默认接单负责人: [person.id] }, requestId: crypto.randomUUID(),
      }, provider.id, demo);
      changed();
    } catch (cause: unknown) { setError(getApiErrorMessage(cause, '设置默认接单人失败')); }
    finally { setBusy(''); }
  };
  return <>
    <form className="provider-search" onSubmit={event => {
      event.preventDefault(); setSearch(input.trim()); setCursor(undefined); setPrevious([]);
    }}>
      <Input aria-label={kind === 'staff' ? '搜索服务人员' : '搜索关联项目'}
        placeholder={kind === 'staff' ? '输入人员姓名' : '输入项目名称或地址'}
        value={input} onChange={event => setInput(event.target.value)} />
      <Button type="submit" variant="outline">查询</Button>
    </form>
    {error && <p className="inline-error" role="alert">{error}</p>}
    {rows.isPending ? <p className="muted">正在加载</p> : rows.error ? <div className="inline-error">
      {getApiErrorMessage(rows.error)}<Button variant="ghost" onClick={() => rows.refetch()}>重试</Button>
    </div> : <>
      {!rows.data.items.length && <div className="empty-state"><p>{kind === 'staff' ? '暂无关联服务人员' : '暂无关联项目'}</p></div>}
      {rows.data.items.map(person => {
        const current = Array.isArray(provider.values['默认接单负责人']) && provider.values['默认接单负责人'].includes(person.id);
        const afterSales = Array.isArray(person.values['售后负责经销商']) && person.values['售后负责经销商'].includes(provider.id)
          && String(person.values['接单责任归属']) === '服务商负责';
        return <article className="relation-card provider-relation" key={person.id}>
          <div className="relation-information">
            <div className="relation-title">
              <h3>{kind === 'projects' ? <Link to={'/projects/' + person.id}>{person.name}</Link> : person.name}</h3>
              {kind === 'staff' ? <>
                <span className={'status-pill ' + (display(person, '状态') === '在岗' ? 'active' : 'inactive')}>{display(person, '状态')}</span>
                {current && <span className="status-pill active"><Star size={12} /> 默认接单人</span>}
              </> : <span className="status-pill">{afterSales ? '当前售后负责' : '项目协作'}</span>}
            </div>
            {kind === 'staff' ? <p>电话：{display(person, '电话')} · {display(person, '人员类型')}</p> : <>
              <p>{display(person, '详细地址')}</p>
              <p>接单负责人：<DispatchOwner record={person} /></p>
            </>}
          </div>
          {kind === 'staff' && !current && canWrite && <Button variant="outline" size="sm"
            disabled={Boolean(busy) || display(person, '状态') !== '在岗'}
            aria-label={'将' + person.name + '设为默认接单人'} onClick={() => setDefault(person)}>
            {busy === person.id ? '正在设置' : '设为默认接单人'}
          </Button>}
        </article>;
      })}
      <div className="directory-pagination">
        <span>{rows.data.total !== undefined ? '共 ' + rows.data.total + ' 条 · ' : ''}第 {previous.length + 1} 页</span>
        <div>
          <Button variant="outline" size="sm" disabled={!previous.length || rows.isFetching}
            onClick={() => { setCursor(previous.at(-1)); setPrevious(previous.slice(0, -1)); }}><ChevronLeft size={15} />上一页</Button>
          <Button variant="outline" size="sm" disabled={!rows.data.hasMore || rows.isFetching}
            onClick={() => { setPrevious([...previous, cursor]); setCursor(rows.data.nextCursor); }}>下一页<ChevronRight size={15} /></Button>
        </div>
      </div>
    </>}
  </>;
}

export default function ProviderDetailPage() {
  const { id = '' } = useParams();
  const { metadata, version } = useService();
  const [tab, setTab] = useState('overview');
  const [editing, setEditing] = useState(false);
  const provider = useQuery({
    queryKey: ['provider-detail', id, version], queryFn: () => serviceCenter.get('providers', id), enabled: metadata.connected,
  });
  useEffect(() => { setTab('overview'); setEditing(false); }, [id]);
  const def = metadata.entities.find(item => item.key === 'providers');
  const canRead = (key: EntityKey) => metadata.entities.some(item => item.key === key);
  const canWrite = metadata.writesEnabled && def && !def.readOnly;
  return <div className="business-page">
    <Link className="back-link" to="/directory/providers"><ArrowLeft size={16} />返回服务商档案</Link>
    {provider.isPending ? <p className="muted">正在加载服务商档案</p> : provider.error ? <div className="connection-panel">
      <p>{getApiErrorMessage(provider.error)}</p><Button variant="outline" onClick={() => provider.refetch()}>重试</Button>
    </div> : <>
      <div className="page-heading"><h1>{provider.data.name}</h1>
        {canWrite ? <Button variant="outline" onClick={() => setEditing(true)}>编辑档案</Button> : <span className="edition-tag">只读浏览</span>}
      </div>
      <section className="directory-panel">
        <nav className="master-tabs" aria-label="服务商档案页签">
          {[{ key: 'overview', name: '概览' }, ...(canRead('staff') ? [{ key: 'staff', name: '服务人员' }] : []),
            ...(canRead('projects') ? [{ key: 'projects', name: '关联项目' }] : [])].map(item =>
            <Button key={item.key} variant={tab === item.key ? 'default' : 'ghost'}
              aria-pressed={tab === item.key} onClick={() => setTab(item.key)}>{item.name}</Button>)}
        </nav>
        {tab === 'overview' ? <div className="master-profile"><dl>
          {['联系人', '对接电话', '承接类型', '准入状态', '默认接单负责人', '服务区域', '备注'].map(field =>
            <div key={field}><dt>{field}</dt><dd>{display(provider.data, field)}</dd></div>)}
        </dl></div> : <ProviderRelations key={id + tab} provider={provider.data} kind={tab === 'staff' ? 'staff' : 'projects'} />}
      </section>
      {editing && <RecordEditor entity="providers" record={provider.data} onClose={() => setEditing(false)} onSaved={() => provider.refetch()} />}
    </>}
  </div>;
}
