import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { workStatuses, type WorkArchiveDetail, type WorkListItem } from '../../../../shared/work-orders';
import { Button } from '@/components/ui/button';
import { downloadWorkPhoto } from '@/api/work-orders';
import { getApiErrorMessage } from '@/lib/api-error';
import './after-sales.css';

interface Filters { number: string; status: string; handler: string; project: string; day: string }
const initial: Filters = { number: '', status: '', handler: '', project: '', day: '' };
interface Choice { id: string; name: string }
const taskLabels: Record<string, string> = {
  waiting: '待接单', accepted: '已接单', completed: '已完成', transferred: '已转派', cancelled: '已取消',
};
const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai' });
const time = (value: string) => date.format(new Date(value));
const endpoint = '/api/work-archive';

async function read<T>(url: string, params?: object): Promise<T> {
  const response = await axiosForBackend({ url, params });
  if (response.status >= 400) throw Object.assign(new Error('无法读取售后工单'), { response });
  return response.data;
}

function ArchiveDetail({ id, project, fromProject }: { id: string; project: string; fromProject: boolean }) {
  const result = useQuery({
    queryKey: ['work-archive', id], queryFn: () => read<WorkArchiveDetail>(endpoint + '/' + encodeURIComponent(id)), retry: false,
  });
  const [error, setError] = useState('');
  const item = result.data;
  const back = project && fromProject ? '/projects/' + encodeURIComponent(project) + '?tab=work-orders'
    : project ? '/work-archive?project=' + encodeURIComponent(project) : '/work-archive';
  return <>
    <Link className="after-back" to={back}>{project && fromProject ? '返回项目售后工单' : '返回售后工单'}</Link>
    {!item ? <p role="status">{result.error ? getApiErrorMessage(result.error) : '正在读取工单…'}</p> : <div className="after-detail">
      <section className="after-panel after-summary">
        <h1>{item.number}</h1>
        <p>{item.projectName} · {workStatuses[item.status]}</p>
        <dl className="after-fields">
          <div><dt>报修联系人</dt><dd>{item.contact.name} · {item.contact.phone}</dd></div>
          <div><dt>当前负责人</dt><dd>{item.assignee?.name ?? '待派单'}</dd></div>
          <div><dt>提交时间</dt><dd>{time(item.createdAt)}</dd></div>
          <div><dt>问题描述</dt><dd>{item.description}</dd></div>
          {item.appointment && <div><dt>上门预约</dt><dd>{time(item.appointment.start)}{item.visit?.state === 'pending' && ' · 待客户确认'}</dd></div>}
          {item.visit?.contact && <>
            <div><dt>上门地址</dt><dd>{item.visit.contact.address}</dd></div>
            <div><dt>上门联系人</dt><dd>{item.visit.contact.name} · {item.visit.contact.phone}</dd></div>
          </>}
          {item.resolution && <>
            <div><dt>问题原因</dt><dd>{item.resolution.cause}</dd></div>
            <div><dt>解决方式</dt><dd>{item.resolution.solution}</dd></div>
          </>}
        </dl>
        {[...item.customerPhotos, ...item.photos].map((file) => <Button key={file.id} variant="ghost" onClick={() => {
          setError('');
          void downloadWorkPhoto(file.url, file.name, '').catch((failure) => setError(getApiErrorMessage(failure)));
        }}>{file.name}</Button>)}
        {error && <p role="alert" className="after-error">{error}</p>}
      </section>
      <section className="after-panel">
        <h2>节点待办</h2>
        {item.tasks.length ? <ul className="after-timeline">{item.tasks.map((task) => <li key={task.id}>
          <strong>{task.stage === 'coordination' ? '外派协调' : task.stage === 'visit' ? '上门处理' : '接单处理'} · {task.assignee} · {taskLabels[task.status] ?? task.status}</strong>
          <p>派单 {time(task.assignedAt)}{task.acceptedAt && ' · 接单 ' + time(task.acceptedAt)}{task.endedAt && ' · 结束 ' + time(task.endedAt)}</p>
        </li>)}</ul> : <p>暂无待办节点。</p>}
      </section>
      <section className="after-panel">
        <h2>处理记录</h2>
        <ul className="after-timeline">{item.history.map((entry) => <li key={entry.id}>
          <strong>{entry.label} · {entry.actor}</strong><p>{time(entry.at)}</p>
          {entry.note && <p>{entry.note}</p>}
          {entry.communication && <dl className="after-fields">
            <div><dt>联系情况</dt><dd>{entry.communication.situation}</dd></div>
            <div><dt>后续安排</dt><dd>{entry.communication.arrangement}</dd></div>
          </dl>}
        </li>)}</ul>
      </section>
    </div>}
  </>;
}

export function WorkArchiveList({ project, embedded = false }: { project: string; embedded?: boolean }) {
  const startingFilters = { ...initial, project };
  const [draft, setDraft] = useState(startingFilters);
  const [filters, setFilters] = useState(startingFilters);
  const projectQuery = project ? '?project=' + encodeURIComponent(project) + (embedded ? '&from=project' : '') : '';
  const [pages, setPages] = useState<string[]>([]);
  const cursor = pages.at(-1);
  const choices = useQuery({
    queryKey: ['work-archive-filters'],
    queryFn: () => read<{ projects: Choice[]; staff: Choice[] }>(endpoint + '/filters'), enabled: !embedded, retry: false,
  });
  const result = useQuery({
    queryKey: ['work-archive', filters, cursor],
    queryFn: () => read<{ orders: WorkListItem[]; next?: string }>(endpoint, {
      number: filters.number || undefined, status: filters.status || undefined, cursor,
      handler: filters.handler || undefined, project: filters.project || undefined, day: filters.day || undefined,
    }),
    retry: false,
  });
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilters({ ...draft, number: draft.number.trim() });
    setPages([]);
  }
  return <>
    {!embedded && project && <Link className="after-back" to={'/projects/' + encodeURIComponent(project)}>返回项目档案</Link>}
    {!embedded && <header className="page-heading"><h1>{project ? '项目售后工单' : '售后工单'}</h1></header>}
    {!embedded && <section className="after-panel">
      <form className="after-filters" onSubmit={search}>
        <div><label htmlFor="archive-number">工单号</label>
        <input id="archive-number" maxLength={40} value={draft.number} onChange={(event) => setDraft({ ...draft, number: event.target.value })} /></div>
        <div><label htmlFor="archive-status">状态</label>
        <select id="archive-status" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
          <option value="">全部状态</option>
          {Object.entries(workStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></div>
        <div><label htmlFor="archive-project">项目</label>
        <select id="archive-project" disabled={!!project} value={draft.project} onChange={(event) => setDraft({ ...draft, project: event.target.value })}>
          {project ? <option value={project}>{choices.data?.projects.find((item) => item.id === project)?.name ?? '当前项目'}</option> : <option value="">全部项目</option>}
          {!project && choices.data?.projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></div>
        <div><label htmlFor="archive-handler">当前处理人</label>
        <select id="archive-handler" value={draft.handler} onChange={(event) => setDraft({ ...draft, handler: event.target.value })}>
          <option value="">全部人员</option>
          {choices.data?.staff.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></div>
        <div><label htmlFor="archive-day">提交日期</label>
        <input id="archive-day" type="date" value={draft.day} onChange={(event) => setDraft({ ...draft, day: event.target.value })} /></div>
        {choices.error && <p role="alert">项目及处理人筛选项暂不可用。</p>}
        <Button type="submit">查询工单</Button>
      </form>
    </section>}
    <section className="after-panel">
      {result.isPending ? <p role="status">正在读取售后工单…</p> : result.error ? <p role="alert">{getApiErrorMessage(result.error)}</p> : <>
        {result.data.orders.length ? <div className="after-table-wrap">
          <table className="after-table">
            <thead><tr><th>工单号</th>{!embedded && <th>项目</th>}<th>问题类型</th><th>状态</th><th>当前处理人</th><th>最后更新</th><th>操作</th></tr></thead>
            <tbody>{result.data.orders.map((order) => <tr key={order.id}>
              <td><Link to={'/work-archive/' + order.id + projectQuery}>{order.number}</Link></td>
              {!embedded && <td>{order.projectName}</td>}<td>{order.category}</td>
              <td><span className={'after-status ' + order.status}>{workStatuses[order.status]}</span></td>
              <td>{order.assignee?.name ?? '待派单'}</td><td>{time(order.updatedAt)}</td>
              <td><Link to={'/work-archive/' + order.id + projectQuery} aria-label={'查看 ' + order.number}>查看详情</Link></td>
            </tr>)}</tbody>
          </table>
        </div> : <p>{embedded ? '该项目暂无售后工单。' : '本页暂无符合条件的工单。'}</p>}
        <div className="after-pagination">
          {pages.length > 0 && <Button variant="outline" onClick={() => setPages(pages.slice(0, -1))}>上一页</Button>}
          {result.data.next && <Button variant="outline" onClick={() => setPages([...pages, result.data.next!])}>下一页</Button>}
        </div>
      </>}
    </section>
  </>;
}

export default function WorkArchivePage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const project = params.get('project') ?? '';
  return <div className="after-sales">{id ? <ArchiveDetail key={id} id={id} project={project} fromProject={params.get('from') === 'project'} /> : <WorkArchiveList key={project} project={project} />}</div>;
}
