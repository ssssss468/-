import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, MapPin, RefreshCw } from 'lucide-react';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import {
  TICKET_TYPES, TICKET_TYPE_LABELS, TICKET_STATUSES, TICKET_STATUS_LABELS,
  getTicketStatusLabel, type TicketType, type TicketStatus,
} from '@shared/delivery-source/api.interface';
import { listTickets } from '../../api/ticket';
import { getErrorMessage } from '../../utils/api-error';
import TicketDetailPage from '../ticket-detail/TicketDetailPage';

/** Uses the same server-authorized list, detail and editors as the management site. */
export default function MobileAdminWorkPage({ userId }: { userId: string }) {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const keyword = params.get('adminKeyword') || '';
  const ticketType = TICKET_TYPES.includes(params.get('adminType') as TicketType)
    ? params.get('adminType') as TicketType : undefined;
  const status = TICKET_STATUSES.includes(params.get('adminStatus') as TicketStatus)
    ? params.get('adminStatus') as TicketStatus : undefined;
  const rawPage = Number(params.get('adminPage'));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const [draft, setDraft] = useState({ keyword, ticketType: ticketType || '', status: status || '' });
  useEffect(() => setDraft({ keyword, ticketType: ticketType || '', status: status || '' }), [keyword, ticketType, status]);
  const scroll = useRef<HTMLElement>(null);
  useEffect(() => { scroll.current?.scrollTo({ top: 0 }); }, [id, page]);
  const query = useQuery({
    queryKey: ['tickets', 'list', 'admin-mobile', userId, keyword, ticketType, status, page],
    queryFn: () => listTickets({ keyword, ticketType, status, page, pageSize: 25 }),
    enabled: !id,
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });
  const listParams = new URLSearchParams();
  for (const [name, value] of Object.entries({
    adminKeyword: keyword, adminType: ticketType, adminStatus: status, adminPage: page > 1 ? String(page) : '',
  })) if (value) listParams.set(name, value);
  const listUrl = '/delivery/m' + (listParams.size ? '?' + listParams : '');
  const detailUrl = (ticketId: string, edit = false) => {
    const next = new URLSearchParams(listParams);
    if (edit) next.set('edit', '1');
    return '/delivery/m/work/' + encodeURIComponent(ticketId) + (next.size ? '?' + next : '');
  };
  const changePage = (next: number) => {
    const copy = new URLSearchParams(listParams);
    if (next > 1) copy.set('adminPage', String(next)); else copy.delete('adminPage');
    setParams(copy);
  };

  if (id) return <main ref={scroll} className="delivery-mobile work-page admin-work-page mx-auto w-full min-w-0 max-w-4xl">
    <TicketDetailPage mobileBackTo={listUrl} />
  </main>;

  return <main ref={scroll} className="delivery-mobile work-page mx-auto w-full min-w-0 max-w-2xl space-y-3">
    <header className="flex items-center gap-2">
      <Link to="/delivery/m/start" aria-label="返回客户端首页" className="inline-flex min-h-11 min-w-11 items-center justify-center text-primary"><ChevronLeft size={20}/></Link>
      <h1 className="flex-1 text-xl font-semibold">全部工单</h1>
      {query.data && <span role="status" className="text-sm text-muted-foreground">共 {query.data.total} 条</span>}
      <Button aria-label="刷新全部工单" variant="ghost" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCw size={18}/></Button>
    </header>
    <form className="space-y-3" aria-label="筛选全部工单" onSubmit={event => {
      event.preventDefault();
      const next = new URLSearchParams();
      if (draft.keyword.trim()) next.set('adminKeyword', draft.keyword.trim());
      if (draft.ticketType) next.set('adminType', draft.ticketType);
      if (draft.status) next.set('adminStatus', draft.status);
      setParams(next);
    }}>
      <Input aria-label="搜索全部工单" placeholder="工单编号、标题或联系人" value={draft.keyword} onChange={event => setDraft({ ...draft, keyword: event.target.value })}/>
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1 text-sm">工单类型
          <select aria-label="工单类型" className="block h-11 w-full rounded-lg border bg-background px-3" value={draft.ticketType} onChange={event => setDraft({ ...draft, ticketType: event.target.value as TicketType | '' })}>
            <option value="">全部</option>{TICKET_TYPES.map(type => <option key={type} value={type}>{TICKET_TYPE_LABELS[type]}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">工单状态
          <select aria-label="工单状态" className="block h-11 w-full rounded-lg border bg-background px-3" value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value as TicketStatus | '' })}>
            <option value="">全部</option>{TICKET_STATUSES.map(value => <option key={value} value={value}>{TICKET_STATUS_LABELS[value]}</option>)}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="outline" onClick={() => { setDraft({ keyword: '', ticketType: '', status: '' }); setParams({}); }}>重置</Button>
        <Button type="submit">查询</Button>
      </div>
    </form>
    {query.isPending && <p role="status">正在读取全部工单…</p>}
    {query.isError && <div role="alert" className="space-y-2"><p>{getErrorMessage(query.error, '全部工单读取失败，请重试')}</p><Button variant="outline" onClick={() => void query.refetch()}>重试</Button></div>}
    {!query.isError && query.data?.items.map(ticket => <article key={ticket.id} className="relative space-y-3">
      <Link to={detailUrl(ticket.id)} aria-label={'查看工单 ' + ticket.ticketNo} className="absolute inset-0 z-10 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"/>
      <div className="flex items-start justify-between gap-3"><h2 className="font-semibold">{ticket.projectName || ticket.title || '尚未关联项目'}</h2><span className="shrink-0 text-xs text-muted-foreground">{TICKET_TYPE_LABELS[ticket.ticketType]}</span></div>
      <p className="text-sm text-muted-foreground">{ticket.ticketNo}</p>
      {ticket.serviceAddress && <p className="flex items-start gap-1 text-sm text-muted-foreground"><MapPin size={16} className="mt-0.5 shrink-0" aria-hidden/>{ticket.serviceAddress}</p>}
      <p className="text-sm text-primary">{getTicketStatusLabel(ticket.status, ticket.ticketType, ticket.currentNode)}</p>
      <div className="relative z-20 grid grid-cols-2 gap-3">
        <Button variant="outline" asChild><Link to={detailUrl(ticket.id)}>查看工单</Link></Button>
        <Button asChild><Link to={detailUrl(ticket.id, true)}>编辑工单</Link></Button>
      </div>
    </article>)}
    {query.data?.total === 0 && <p className="py-8 text-center text-sm text-muted-foreground">没有匹配的工单，请调整筛选条件。</p>}
    {query.data && query.data.total > 25 && <nav aria-label="全部工单分页" className="flex items-center justify-between gap-2 py-3">
      <Button variant="outline" disabled={page === 1 || query.isFetching} onClick={() => changePage(page - 1)}>上一页</Button>
      <span className="text-sm">{page} / {Math.ceil(query.data.total / 25)}</span>
      <Button variant="outline" disabled={page * 25 >= query.data.total || query.isFetching} onClick={() => changePage(page + 1)}>下一页</Button>
    </nav>}
  </main>;
}
