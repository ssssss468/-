import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Camera, ChevronRight, ClipboardCheck, ClipboardList, Headset, LocateFixed, RefreshCw, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getApiErrorMessage } from '@/lib/api-error';
import { closeWork, downloadWorkPhoto, workAction, workDetail, workList } from '@/api/work-orders';
import { workStatuses, type WorkAction, type WorkListItem, type WorkOrderDetail, type WorkPhoto, type WorkStatus } from '../../../../shared/work-orders';
import './work-orders.css';

const format = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
});
const time = (at: string) => format.format(new Date(at));
const myOrdersPath = '/my-work-orders';
const historyOrder = (order: WorkListItem) => order.historical || order.status === 'closed';
const filters = [
  { value: 'pending', label: '待处理' },
  { value: 'history', label: '已处理' },
] as const;

function Status({ status, historical }: { status: WorkStatus; historical?: boolean }) {
  return <span className={'work-status ' + (historical ? 'closed' : status)}>
    {historical ? '已转派' : workStatuses[status]}
  </span>;
}

function notice(error: unknown) {
  return getApiErrorMessage(error, error instanceof Error && !('response' in error) ?
    error.message : '操作失败，请稍后重试。');
}

function Feedback({ message }: { message?: string }) {
  return message ? <p className="work-error" role="alert">{message}</p> : null;
}

function PhotoLinks({ files, download }: { files: WorkPhoto[]; download: (file: WorkPhoto) => void }) {
  return files.length ? <ul className="work-files">{files.map((file) => <li key={file.id}>
    <button type="button" onClick={() => download(file)}><Camera size={16} />{file.name}</button>
  </li>)}</ul> : null;
}

function position(): Promise<GeolocationCoordinates> {
  return new Promise((resolve, reject) => {
    if (!window.isSecureContext || !navigator.geolocation) {
      reject(new Error('请在支持定位的飞书移动端或 HTTPS 页面打开工单。'));
      return;
    }
    navigator.geolocation.getCurrentPosition((result) => resolve(result.coords), (error) =>
      reject(new Error(error.code === 1 ? '请允许定位后重试。' : '暂未获取准确位置，请到开阔处重试。')),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
  });
}

function WorkDetail({ id, staff, back }: { id: string; staff: string; back: string }) {
  const query = useQuery({ queryKey: ['work-detail', id, staff], queryFn: () => workDetail(id, staff), retry: false });
  const client = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');
  const [cause, setCause] = useState('');
  const [solution, setSolution] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const ticket = query.data;

  async function run(label: string, task: () => Promise<WorkOrderDetail | { transferred: true }>) {
    if (busy) return;
    setError('');
    setBusy(label);
    try {
      const updated = await task();
      void client.invalidateQueries({ queryKey: ['work-list'] });
      if ('transferred' in updated) {
        client.removeQueries({ queryKey: ['work-detail', id, staff], exact: true });
        navigate(back, { replace: true, state: { transferred: true } });
      } else client.setQueryData(['work-detail', id, staff], updated);
    } catch (error) { setError(notice(error)); }
    finally { setBusy(''); }
  }

  const act = (label: string, action: WorkAction) => run(label, () => workAction(id, staff, action));

  async function checkIn() {
    await run('定位打卡', async () => {
      const coords = ticket?.demo ? { ...ticket.demo, accuracy: 10 } : await position();
      return workAction(id, staff, { type: 'checkIn', latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy });
    });
  }

  function addFiles(selection: FileList) {
    setError('');
    const selected = Array.from(selection);
    if (files.length + selected.length > 3 || selected.some((file) => file.size > 10 * 1024 * 1024)) {
      setError('最多上传 3 张照片，每张不超过 10 MB。');
      return;
    }
    setFiles((current) => [...current, ...selected]);
  }

  function download(file: WorkPhoto) {
    void downloadWorkPhoto(file.url, file.name, staff).catch((err) => setError(notice(err)));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cause.trim() || !solution.trim()) { setError('请填写问题原因和解决方式。'); return; }
    void run('办结', () => closeWork(id, staff, cause.trim(), solution.trim(), files));
  }

  if (!ticket) return <div className="work-page">
    <Link className="work-back" to={back}><ArrowLeft size={17} />返回我的工单</Link>
    <section className="work-panel"><p role="status">{query.isPending ? '正在加载工单…' : notice(query.error)}</p>
      {query.isError && <Button variant="outline" onClick={() => query.refetch()}>重新加载</Button>}
    </section>
  </div>;

  const onsite = ticket.mode === 'onsite';
  const assignmentLabel = ticket.status === 'unassigned' ? '派单' : '转派';
  return <div className="work-page">
    <Link className="work-back" to={back}><ArrowLeft size={17} />返回我的工单</Link>
    <header className="work-heading">
      <div><h1>{ticket.canAccept || ticket.canHandle || ticket.canAssign ? '工单处理' : '工单详情'}</h1>
        <p>{ticket.number} · {ticket.projectName}</p></div>
      <Status status={ticket.status} historical={ticket.historical} />
    </header>
    {ticket.canAccept && <div className="work-accept">
      <Button disabled={!!busy} onClick={() => act('接单', { type: 'accept' })}>{busy === '接单' ? '正在接单…' : '接单'}</Button>
    </div>}
    {ticket.pilot && !ticket.historical && <p className="work-feedback">试点工单。上门打卡会读取手机当前定位，试点期间可在任意地点完成。</p>}
    {ticket.historical && <p className="work-feedback" role="status">工单已转派，此处可回看处理记录。</p>}
    <Feedback message={error} />
    {busy && <p className="work-feedback" role="status">正在{busy}…</p>}
    <div className="work-detail-grid">
      <div className="work-column">
        <section className="work-panel">
          <h2>报修信息</h2>
          <dl className="work-fields">
            <div><dt>项目</dt><dd>{ticket.projectName}</dd></div>
            {ticket.address && <div><dt>项目地址</dt><dd>{ticket.address}</dd></div>}
            {ticket.contact && <div><dt>报修联系人</dt><dd>{ticket.contact.name} · <a href={'tel:' + ticket.contact.phone.replace(/[^+\d]/g, '')}>{ticket.contact.phone}</a></dd></div>}
            <div><dt>问题类型</dt><dd>{ticket.category}</dd></div>
            <div><dt>故障描述</dt><dd>{ticket.description}</dd></div>
          </dl>
          <PhotoLinks files={ticket.customerPhotos} download={download} />
        </section>

        {(ticket.canAssign || ticket.canHandle) && <section className="work-panel">
          <div className="work-section-heading">
            <h2>现场处理</h2>
            {ticket.canAssign && <Button variant="outline" aria-expanded={assigning} disabled={!!busy} onClick={() => setAssigning(!assigning)}>{assignmentLabel}</Button>}
          </div>
          {assigning && <form className="work-form work-transfer" onSubmit={(event) => {
            event.preventDefault();
            void act(assignmentLabel, { type: 'assign', staffId: target, reason });
          }}>
            {ticket.candidates.length ? <>
              <label htmlFor="target">接手人员</label>
              <select id="target" required value={target} disabled={!!busy} onChange={(event) => setTarget(event.target.value)}>
                <option value="">请选择</option>
                {ticket.candidates.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
              </select>
              <label htmlFor="reason">{assignmentLabel}原因</label>
              <textarea id="reason" rows={2} required maxLength={300} disabled={!!busy} value={reason} onChange={(event) => setReason(event.target.value)} />
              <Button type="submit" disabled={!!busy || !target || !reason.trim()}>确认{assignmentLabel}</Button>
            </> : <p className="work-muted">当前项目暂无可指派的其他在岗人员。</p>}
          </form>}
          {ticket.canHandle && <>
            <fieldset className="work-modes">
              <legend>处理方式</legend>
              <Button variant={ticket.mode === 'remote' ? 'default' : 'outline'} aria-pressed={ticket.mode === 'remote'}
                disabled={!!busy || !!ticket.checkIn} onClick={() => act('保存', { type: 'mode', mode: 'remote' })}>远程处理</Button>
              <Button variant={onsite ? 'default' : 'outline'} aria-pressed={onsite}
                disabled={!!busy} onClick={() => act('保存', { type: 'mode', mode: 'onsite' })}>上门处理</Button>
            </fieldset>
            {onsite && <div className="work-checkin">
              {ticket.checkIn ? <p><ClipboardCheck size={19} />已到场打卡 · {time(ticket.checkIn.at)}{ticket.checkIn.pilot ? ' · 试点定位' : ' · 距项目 ' + ticket.checkIn.distance + ' 米'}</p> :
                <><Button variant="outline" disabled={!!busy || !ticket.canCheckIn} onClick={checkIn}><LocateFixed size={17} />{ticket.demo ? '使用演示位置打卡' : '上门打卡'}</Button>
                  {!ticket.canCheckIn && <p className="work-muted">项目尚未配置签到位置及范围。</p>}</>}
            </div>}
            {ticket.mode && <form className="work-form work-resolution-form" onSubmit={submit}>
              <h3>填写处理结果</h3>
              <p className="work-muted">问题原因和解决方式会在办结后显示给客户。</p>
              <label htmlFor="cause">问题原因</label>
              <textarea id="cause" required rows={3} maxLength={500} value={cause} disabled={!!busy} onChange={(event) => setCause(event.target.value)} />
              <label htmlFor="solution">解决方式</label>
              <textarea id="solution" required rows={4} maxLength={1000} value={solution} disabled={!!busy} onChange={(event) => setSolution(event.target.value)} />
              <label htmlFor="work-photo">处理照片{onsite ? '（必填）' : '（选填）'}</label>
              <div className="work-photo-actions">
                <label className="work-photo-picker" htmlFor="work-photo"><Camera size={17} />选择照片
                  <input id="work-photo" type="file" accept="image/jpeg,image/png,image/webp,.heic,.heif" multiple disabled={!!busy}
                    onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ''; }} />
                </label>
                <label className="work-photo-picker work-camera" htmlFor="work-camera"><Camera size={17} />现场拍照
                  <input id="work-camera" type="file" accept="image/*" capture="environment" disabled={!!busy}
                    onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ''; }} />
                </label>
              </div>
              {files.length > 0 && <ul className="work-files">{files.map((file, index) => <li key={index}>
                <span>{file.name}</span><button type="button" disabled={!!busy} aria-label={'移除 ' + file.name} onClick={() =>
                  setFiles((current) => current.filter((_, position) => index !== position))}><X size={15} /></button>
              </li>)}</ul>}
              <Button type="submit" disabled={!!busy || (onsite && (!ticket.checkIn || !files.length))}>提交结果并办结</Button>
            </form>}
          </>}
        </section>}
        {ticket.resolution && <section className="work-panel">
          <h2>处理结果</h2>
          <dl className="work-fields">
            <div><dt>问题原因</dt><dd>{ticket.resolution.cause}</dd></div>
            <div><dt>解决方式</dt><dd>{ticket.resolution.solution}</dd></div>
          </dl>
          <PhotoLinks files={ticket.photos} download={download} />
        </section>}
      </div>
      <aside className="work-column">
        <section className="work-panel">
          <h2>处理记录</h2>
          <ol className="work-history">
            {ticket.history.map((item) => <li key={item.id}>
              <strong>{item.label}</strong><time dateTime={item.at}>{time(item.at)}</time>
              <p>{item.actor}{item.note ? ' · ' + item.note : ''}</p>
            </li>)}
          </ol>
        </section>
      </aside>
    </div>
  </div>;
}

export default function WorkOrdersPage() {
  return <div className="service-workspace work-standalone">
    <header className="work-brand"><Headset size={21} /><strong>艾服务</strong></header>
    <main><WorkOrdersContent /></main>
  </div>;
}

function WorkOrdersContent() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const staff = params.get('demoStaff') === 'staff-li' ? 'staff-li' : 'staff-chen';
  const tab = params.get('view') === 'history' ? 'history' : 'pending';
  const suffix = new URLSearchParams();
  if (tab === 'history') suffix.set('view', 'history');
  if (import.meta.env.DEV && staff === 'staff-li') suffix.set('demoStaff', 'staff-li');
  const query = suffix.size ? '?' + suffix.toString() : '';
  const [search, setSearch] = useState('');
  const list = useQuery({ queryKey: ['work-list', staff], queryFn: () => workList(staff), enabled: !id, retry: false });
  if (id) return <WorkDetail key={id + staff} id={id} staff={staff} back={myOrdersPath + query} />;
  const orders = list.data?.orders ?? [];
  const keyword = search.trim().toLowerCase();
  const filtered = orders.filter((order) => historyOrder(order) === (tab === 'history'));
  const visible = filtered.filter((order) => !keyword ||
    [order.number, order.projectName, order.description].some((value) => value.toLowerCase().includes(keyword)));
  return <div className="work-page">
    <header className="work-heading">
      <div><h1>我的工单</h1></div>
      <Button variant="outline" onClick={() => list.refetch()} disabled={list.isFetching}><RefreshCw size={16} />刷新</Button>
    </header>
    {list.data?.demo && <div className="work-demo">
      <label htmlFor="demo-staff">演示处理人</label>
      <select id="demo-staff" value={staff} onChange={(event) => {
        setSearch('');
        setParams(event.target.value === 'staff-li' ? { demoStaff: 'staff-li' } : {});
      }}>
        <option value="staff-chen">陈工</option><option value="staff-li">李工</option>
      </select>
    </div>}
    {list.isError ? <section className="work-panel"><Feedback message={notice(list.error)} /></section> :
      <section className="work-panel work-list">
        <div className="work-list-tools">
          <div className="work-filters" aria-label="筛选工单">
            {filters.map((item) => <Button key={item.value} type="button"
              variant={tab === item.value ? 'default' : 'ghost'} aria-pressed={tab === item.value}
              onClick={() => setParams((current) => {
                const next = new URLSearchParams(current);
                if (item.value === 'history') next.set('view', 'history');
                else next.delete('view');
                return next;
              })}>{item.label}</Button>)}
          </div>
          <label className="work-search">
            <Search size={17} />
            <input type="search" aria-label="搜索工单" placeholder="搜索工单号、项目或问题" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
        </div>
        {list.isPending ? <p className="work-empty" role="status">正在加载工单…</p> : visible.length ? <ul>
          {visible.map((order) => <li key={order.id}>
            <Link to={myOrdersPath + '/' + order.id + query}>
              <span className="work-ticket-icon"><ClipboardList size={21} /></span>
              <span className="work-list-summary"><strong>{order.projectName}</strong><span>{order.description}</span><small>{order.number} · {time(order.updatedAt)}</small></span>
              <Status status={order.status} historical={order.historical} /><ChevronRight size={17} />
            </Link>
          </li>)}
        </ul> : <p className="work-empty">{keyword ? '未找到匹配的工单' : tab === 'history' ? '暂无已处理的工单' : '暂无待处理的工单'}</p>}
      </section>}
  </div>;
}
