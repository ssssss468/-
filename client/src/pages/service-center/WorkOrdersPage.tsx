import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useMatch, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, CalendarClock, Camera, ChevronRight, ClipboardCheck, ClipboardList, Headset, LocateFixed, Phone, RefreshCw, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getApiErrorMessage } from '@/lib/api-error';
import { closeWork, downloadWorkPhoto, workAction, workDetail, workList, workProjectProfile } from '@/api/work-orders';
import { workStatuses, type WorkAction, type WorkListItem, type WorkOrderDetail, type WorkPhoto, type WorkRating, type WorkStatus, type WorkTransferResult } from '../../../../shared/work-orders';
const chinaDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', dateStyle: 'short' });
const chinaTime = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit' });
import ProjectDetailPage from './ProjectDetailPage';
import './service-center.css';
import './work-orders.css';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import { SearchableOptionSelect } from '@client/src/delivery/SearchableOptionSelect';

const format = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
});
const time = (at: string) => format.format(new Date(at));
const myOrdersPath = '/my-work-orders';
const filters = [
  { value: 'waiting', label: '待接单' },
  { value: 'working', label: '处理中' },
  { value: 'visit', label: '待上门' },
  { value: 'closed', label: '已完结' },
] as const;

function orderTab(order: WorkListItem) {
  if (order.status === 'closed') return 'closed';
  if (!order.historical && order.status === 'waiting') return 'waiting';
  return order.awaitingVisit ? 'visit' : 'working';
}

function Status({ status, historical, awaitingVisit }: { status: WorkStatus; historical?: boolean; awaitingVisit?: boolean }) {
  return <span className={'work-status ' + (historical ? 'closed' : status)}>
    {historical ? '已转派' : status === 'closed' ? '已完结' : awaitingVisit ? '待上门' : workStatuses[status]}
  </span>;
}

const ratingLabels = [
  ['attitude', '服务态度'],
  ['technical', '技术水平'],
  ['timeliness', '服务及时'],
  ['clarity', '表达清晰'],
] as const;

function CustomerRating({ rating, refreshing, refresh, error }: { rating?: WorkRating; refreshing: boolean; refresh: () => void; error?: string }) {
  const scores = rating?.scores;
  return <section className="work-panel" aria-labelledby="work-customer-rating">
    <h2 id="work-customer-rating">客户评价</h2>
    {rating ? <dl className="work-fields">
      {typeof rating.resolved === 'boolean' && <div><dt>是否解决</dt><dd>{rating.resolved ? '已解决' : '未解决'}</dd></div>}
      {scores ? ratingLabels.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{scores[key]} / 5</dd></div>)
        : <div><dt>服务评分</dt><dd>{rating.score} / 5</dd></div>}
      {rating.comment && <div><dt>评价说明</dt><dd>{rating.comment}</dd></div>}
      {rating.ratedAt && <div><dt>评价时间</dt><dd><time dateTime={rating.ratedAt}>{time(rating.ratedAt)}</time></dd></div>}
    </dl> : <>
      {error ? <Feedback message={error} /> : <p className="work-muted" role="status">客户尚未评价。</p>}
      <Button type="button" variant="outline" disabled={refreshing} onClick={refresh}>
        <RefreshCw size={16} aria-hidden="true" />{refreshing ? '刷新中…' : '刷新评价'}
      </Button>
    </>}
  </section>;
}

function WorkRequiredMark() {
  return <span className="work-required-mark" aria-hidden="true">*</span>;
}

function notice(error: unknown) {
  return getApiErrorMessage(error, error instanceof Error && !('response' in error) ?
    error.message : '操作失败，请稍后重试。');
}

const actionConfirmation: Record<string, string> = {
  派单: '工单已派单',
  保存沟通进展: '沟通进展已保存，客户可查看',
  保存预约: '上门时间已保存',
  取消预约: '上门预约已取消',
  定位打卡: '到场打卡成功',
  办结: '工单已办结，客户可查看处理结果',
};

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

function WorkProject({ id, staff, back }: { id: string; staff: string; back: string }) {
  const query = useQuery({
    queryKey: ['work-project', id, staff], queryFn: () => workProjectProfile(id, staff), retry: false, staleTime: 30000,
  });
  const result = query.data;
  if (result && !('services' in result)) return <ProjectDetailPage projectId={result.projectId} returnTo={back} />;
  const project = result && 'services' in result ? result : undefined;
  return <div className="work-page work-project">
    <Link className="work-back" to={back}><ArrowLeft size={17} />返回工单</Link>
    <header className="work-heading"><h1>项目档案</h1></header>
    {project ? <div className="work-column">
      <section className="work-panel">
        <h2>{project.name}</h2>
        <dl className="work-fields">
          {project.number && <div><dt>项目编号</dt><dd>{project.number}</dd></div>}
          {project.status && <div><dt>项目状态</dt><dd>{project.status}</dd></div>}
          {project.address && <div><dt>项目地址</dt><dd>{project.address}</dd></div>}
          {project.responsibility && <div><dt>接单责任</dt><dd>{project.responsibility}</dd></div>}
          {project.serviceScope && <div><dt>服务范围</dt><dd>{project.serviceScope}</dd></div>}
        </dl>
      </section>
      <section className="work-panel work-responsibility">
        <h2>服务责任</h2>
        {project.services.length ? <ul>{project.services.map((item) => <li key={item.id}>
          <strong>{item.name}</strong>{item.status && <span>{item.status}</span>}
          {item.scope && <p>{item.scope}</p>}
        </li>)}</ul> : !project.serviceNote && <p className="work-muted">暂无服务责任记录。</p>}
        {project.serviceNote && <p className="work-muted">{project.serviceNote}</p>}
      </section>
    </div> : <section className="work-panel">
      {query.isPending ? <p role="status">正在加载项目档案…</p> : <>
        <Feedback message={notice(query.error)} />
        <Button variant="outline" onClick={() => query.refetch()}>重试</Button>
      </>}
    </section>}
  </div>;
}

function WorkDetail({ id, staff, back }: { id: string; staff: string; back: string }) {
  const query = useQuery({
    queryKey: ['work-detail', id, staff], queryFn: () => workDetail(id, staff), retry: false,
    refetchInterval: (state) => state.state.data?.calendarSync === 'pending' ? 5000 :
      state.state.data?.visit?.state === 'pending' || state.state.data?.transferNotification?.status === 'pending' ? 15000 : false,
  });
  const client = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [target, setTarget] = useState('');
  const [reason, setReason] = useState('');
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const [visitTime, setVisitTime] = useState('');
  const [remote, setRemote] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [externalOpen, setExternalOpen] = useState(false);
  const [visitProvider, setVisitProvider] = useState('');
  const [visitTarget, setVisitTarget] = useState('');
  const [visitNote, setVisitNote] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelExternalOpen, setCancelExternalOpen] = useState(false);
  const [cancelExternalReason, setCancelExternalReason] = useState('');
  const [cause, setCause] = useState('');
  const [solution, setSolution] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [situation, setSituation] = useState<string>();
  const [arrangement, setArrangement] = useState<string>();
  const [acceptError, setAcceptError] = useState('');
  const acceptanceRequested = useRef(false);
  const ticket = query.data;
  const canAccept = ticket?.canAccept ?? false;
  const feedbackId = 'work-action-' + id;
  const communication = {
    situation: situation ?? ticket?.communication?.situation ?? '',
    arrangement: arrangement ?? ticket?.communication?.arrangement ?? '',
  };
  const communicationReady = Boolean(communication.situation.trim() && communication.arrangement.trim());

  useEffect(() => {
    if (!canAccept || acceptanceRequested.current) return;
    acceptanceRequested.current = true;
    void workAction(id, staff, { type: 'accept' }).then((accepted) => {
      if ('transferred' in accepted) return;
      toast.dismiss('work-accept-' + id);
      client.setQueryData(['work-detail', id, staff], accepted);
      void client.invalidateQueries({ queryKey: ['work-list'] });
    }).catch((error) => {
      const message = notice(error);
      setAcceptError(message);
      toast.error('自动接单失败', { id: 'work-accept-' + id, description: message, duration: Infinity, closeButton: true });
    });
  }, [canAccept, acceptError, client, id, staff]);

  function showError(message: string) {
    setError(message);
    toast.error(message, { id: feedbackId, duration: Infinity, closeButton: true });
  }

  async function run(label: string, task: () => Promise<WorkOrderDetail | WorkTransferResult>) {
    if (busy) return;
    setError('');
    setBusy(label);
    toast.loading('正在' + label + '…', { id: feedbackId, closeButton: false });
    try {
      const updated = await task();
      void client.invalidateQueries({ queryKey: ['work-list'] });

      if ('transferred' in updated) {
        const title = label === '派单' ? '工单已派单' :
          label === '申请外派' ? '已交外派协调员' :
          label === '外派派单' ? '已指派外派上门人员' :
          label === '取消外派' ? '外派已取消' : '工单已内部转派';
        if (updated.notification === 'pending') {
          toast.warning(title + '，飞书卡片待发送', {
            id: feedbackId, description: '系统会自动重试，接单人也可从「售后工单」打开。', duration: 10000, closeButton: true,
          });
          if (label !== '派单') {
            await query.refetch();
            return;
          }
        } else {
          toast.success(title + (updated.notification === 'sent' ? '，飞书已受理卡片发送' : ''), {
            id: feedbackId, duration: 5000, closeButton: true,
          });
        }
        client.removeQueries({ queryKey: ['work-detail', id, staff], exact: true });
        navigate(back, { replace: true, state: { transferred: true } });
      } else {
        if (updated.canAccept) acceptanceRequested.current = false;
        client.setQueryData(['work-detail', id, staff], updated);
        if (label === '取消外派') {
          setCancelExternalOpen(false);
          setCancelExternalReason('');
        }
        if (label === '重试发送') {
          if (updated.transferNotification?.status === 'sent') {
            toast.success('飞书已受理卡片发送', { id: feedbackId, duration: 5000, closeButton: true });
          } else {
            toast.warning('飞书卡片仍待发送', { id: feedbackId, duration: 8000, closeButton: true });
          }
          return;
        }
        toast.success(actionConfirmation[label] ?? '操作成功', {
          id: feedbackId,
          duration: 5000,
          closeButton: true,
          description: label === '保存预约' && updated.visit?.state === 'pending' ? '等待客户确认上门信息。' :
            (label === '保存预约' || label === '取消预约') && updated.calendarSync === 'pending' ? '飞书日历正在同步。' : undefined,
        });
        if (label === '取消预约') {
          setCancelOpen(false);
          setCancelReason('');
          setAppointmentOpen(false);
        }
        if (label === '保存预约') {
          setAppointmentOpen(false);
          setVisitTarget('');
          setTransferOpen(false);
          setVisitNote('');
        }
      }
    } catch (error) { showError(notice(error)); }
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
      showError('最多上传 3 张照片，每张不超过 10 MB。');
      return;
    }
    setFiles((current) => [...current, ...selected]);
  }

  function download(file: WorkPhoto) {
    void downloadWorkPhoto(file.url, file.name, staff).catch((err) => showError(notice(err)));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!cause.trim() || !solution.trim()) { showError('请填写问题原因和解决方式。'); return; }
    if (ticket?.stage !== 'visit' && !communicationReady) { showError('请填写沟通情况和后续安排。'); return; }
    void run('办结', () => closeWork(id, staff, cause.trim(), solution.trim(), files,
      ticket?.stage === 'visit' ? undefined : communication));
  }

  if (!ticket) return <div className="work-page">
    <Link className="work-back" to={back}><ArrowLeft size={17} />返回售后工单</Link>
    <section className="work-panel"><p role="status">{query.isPending ? '正在加载工单…' : notice(query.error)}</p>
      {query.isError && <Button variant="outline" onClick={() => query.refetch()}>重新加载</Button>}
    </section>
  </div>;

  const onsite = ticket.stage === 'visit';
  const coordinating = ticket.stage === 'coordination';
  const remoteSelected = remote || ticket.mode === 'remote';
  const canFinish = ticket.canHandle && (onsite ? !!ticket.appointment && ticket.visit?.state !== 'pending' : remoteSelected);
  const providers = ticket.transferProviders ?? [];
  const selectedProvider = coordinating ? providers.find((provider) => provider.id === visitProvider) : providers[0];
  const transferPeople = selectedProvider?.staff ?? [];
  const projectPath = myOrdersPath + '/' + id + '/project' + (back.includes('?') ? back.slice(back.indexOf('?')) : '');
  function openAppointment(transfer: boolean) {
    if (externalOpen) setVisitNote('');
    setAppointmentOpen(true);
    setTransferOpen(transfer);
    setExternalOpen(false);
    if (!transfer) {
      setVisitProvider('');
      setVisitTarget('');
      setVisitNote('');
    }
  }
  function openExternalRequest() {
    setCancelOpen(false);
    setAppointmentOpen(true);
    setTransferOpen(true);
    setExternalOpen(true);
    setVisitNote('');
  }

  function saveAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = Date.parse(visitTime + ':00+08:00');
    if (!Number.isFinite(value)) { showError('请选择预约上门时间。'); return; }
    if (!onsite && !communicationReady) { showError('请填写沟通情况和后续安排。'); return; }
    void act('保存预约', {
      type: 'schedule', start: new Date(value).toISOString(),
      communication: onsite ? undefined : communication,
    });
  }

  function submitTransfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (externalOpen && !coordinating) {
      void act('申请外派', { type: 'requestExternalVisit', note: visitNote, communication: onsite ? undefined : communication });
      return;
    }
    if (!selectedProvider || !visitTarget) return;
    if (coordinating) {
      void act('外派派单', { type: 'assignExternalVisit', providerId: selectedProvider.id, staffId: visitTarget, note: visitNote.trim() });
      return;
    }
    if (!visitNote.trim()) return;
    void act('内部转派', {
      type: 'transferVisit', providerId: selectedProvider.id, staffId: visitTarget, note: visitNote,
      communication: onsite ? undefined : communication,
    });
  }
  return <div className="work-page">
    <Link className="work-back" to={back}><ArrowLeft size={17} />返回售后工单</Link>
    <header className="work-heading">
      <div><h1>{coordinating && (ticket.canAccept || ticket.canAssignExternal) ? '外派协调' :
        ticket.canAccept || ticket.canHandle || ticket.canAssign ? '工单处理' : '工单详情'}</h1>
        <p>{ticket.number} · {ticket.projectName}</p></div>
      <Status status={ticket.status} historical={ticket.historical} awaitingVisit={ticket.awaitingVisit} />
    </header>
    {canAccept && <section className="work-panel">
      {acceptError ? <>
        <Feedback message={acceptError} />
        <Button variant="outline" onClick={() => { acceptanceRequested.current = false; setAcceptError(''); }}>重试自动接单</Button>
      </> : <p role="status">正在接单…</p>}
    </section>}
    {ticket.pilot && !ticket.historical && <p className="work-feedback">试点工单。上门打卡会读取手机当前定位，试点期间可在任意地点完成。</p>}
    {ticket.historical && <p className="work-feedback" role="status">工单已转派，此处可回看处理记录。</p>}
    {ticket.transferNotification && <section className="work-panel">
      <p role="status">{ticket.transferNotification.assignee} 的飞书派单卡片{ticket.transferNotification.status === 'sent' ? '已由飞书受理' : '待发送'}</p>
      {ticket.transferNotification.status === 'pending' && <Button type="button" variant="outline" disabled={!!busy}
        onClick={() => void act('重试发送', { type: 'retryTransferNotification' })}>重试发送飞书卡片</Button>}
    </section>}
    {ticket.calendarSync === 'pending' && <p className="work-feedback" role="status">飞书日历待同步，系统会自动重试。</p>}
    {ticket.calendarSync === 'synced' && ticket.appointment && <p className="work-feedback">上门预约已同步到飞书日历。</p>}
    <div className="work-detail-grid">
      <div className="work-column">
        {ticket.transferMessage && <section className="work-panel">
          <h2>转派说明</h2>
          <p className="work-muted">来自 {ticket.transferMessage.from}</p>
          <p className="whitespace-pre-wrap break-words">{ticket.transferMessage.note}</p>
        </section>}
        <section className="work-panel">
          <h2>报修信息</h2>
          <dl className="work-fields">
            <div><dt>项目</dt><dd>{ticket.projectName}</dd></div>
            {ticket.address && <div><dt>项目地址</dt><dd>{ticket.address}</dd></div>}
            {ticket.contact && <div><dt>报修联系人</dt><dd>{ticket.contact.name} · <UniversalLink to={'tel:' + ticket.contact.phone.replace(/[^+\d]/g, '')}>{ticket.contact.phone}</UniversalLink></dd></div>}
            <div><dt>问题类型</dt><dd>{ticket.category}</dd></div>
            <div><dt>故障描述</dt><dd>{ticket.description}</dd></div>
          </dl>
          <PhotoLinks files={ticket.customerPhotos} download={download} />
        </section>

        {!ticket.historical && <section className="work-panel">
          <div className="work-section-heading">
            <h2>项目服务责任</h2>
            <Link className="work-inline-link" to={projectPath}>查看项目档案 <ChevronRight size={16} /></Link>
          </div>
          {ticket.serviceResponsibility && <p className="work-muted">{ticket.serviceResponsibility}</p>}
        </section>}

        {(ticket.canAssign || ticket.canHandle || ticket.canAssignExternal || ticket.appointment) && <section className="work-panel">
          <div className="work-section-heading">
            <h2>{coordinating ? '指定外派服务商与人员' : onsite ? '上门处理' : '接单处理'}</h2>
            {ticket.canCancelExternal && <Button variant="outline" disabled={!!busy} aria-expanded={cancelExternalOpen}
              onClick={() => setCancelExternalOpen((open) => !open)}>取消外派</Button>}
            {ticket.canAssign && <Button variant="outline" aria-expanded={assigning} disabled={!!busy} onClick={() => setAssigning(!assigning)}>派单</Button>}
          </div>
          {ticket.canCancelExternal && cancelExternalOpen && <form className="work-form work-resolution-form" onSubmit={(event) => {
            event.preventDefault();
            void act('取消外派', { type: 'cancelExternalVisit', reason: cancelExternalReason });
          }}>
            <p className="work-muted">取消本次外派及预约。工单退回外派申请人，申请人不可用时转为待分派。</p>
            <label htmlFor="cancel-external-reason">取消外派说明<WorkRequiredMark /></label>
            <textarea id="cancel-external-reason" required maxLength={300} rows={2} disabled={!!busy}
              value={cancelExternalReason} onChange={(event) => setCancelExternalReason(event.target.value)} />
            <Button type="submit" variant="destructive" disabled={!!busy || !cancelExternalReason.trim()}>确认取消外派</Button>
          </form>}
          {ticket.canAssign && assigning && <form className="work-form" onSubmit={(event) => {
            event.preventDefault();
            void act('派单', { type: 'assign', staffId: target, reason });
          }}>
            {ticket.candidates.length ? <>
              <label htmlFor="target">接手人员<WorkRequiredMark /></label>
              <SearchableOptionSelect
                value={target}
                disabled={!!busy}
                ariaLabel="接手人员"
                placeholder="请选择接手人员"
                emptyText="暂无可指派的在岗服务人员"
                options={ticket.candidates}
                onChange={setTarget}
              />
              <label htmlFor="reason">派单原因<WorkRequiredMark /></label>
              <textarea id="reason" rows={2} required maxLength={300} disabled={!!busy} value={reason} onChange={(event) => setReason(event.target.value)} />
              <Button type="submit" disabled={!!busy || !target || !reason.trim()}>确认派单</Button>
            </> : <p className="work-muted">暂无可指派的在岗服务人员。</p>}
          </form>}
          {ticket.appointment && <p className="work-appointment"><CalendarClock size={18} />
            预约上门 · {time(ticket.appointment.start)}{ticket.visit?.state === 'pending' && ' · 待客户确认'}
          </p>}
          {ticket.visit?.contact && <dl className="work-fields">
            <div><dt>上门地址</dt><dd>{ticket.visit.contact.address}</dd></div>
            <div><dt>上门联系人</dt><dd>{ticket.visit.contact.name} · <UniversalLink to={'tel:' + ticket.visit.contact.phone.replace(/[^+\d]/g, '')}>{ticket.visit.contact.phone}</UniversalLink></dd></div>
            <div><dt>签到范围</dt><dd>距确认地址 {ticket.visit.radius} 米以内</dd></div>
          </dl>}
          {ticket.canHandle && !onsite && <>
            <div className="work-section-heading">
              <h3 className="work-step-title">联系客户</h3>
              {ticket.contact && <UniversalLink className="work-inline-link" to={'tel:' + ticket.contact.phone.replace(/[^+\d]/g, '')}><Phone size={16} />拨打客户电话</UniversalLink>}
            </div>
            <div className="work-form">
              <p className="work-muted">提交后，这两项会显示在客户 H5，也可先保存沟通进展。</p>
              <label htmlFor="contact-situation">联系后了解的情况<WorkRequiredMark /></label>
              <textarea id="contact-situation" required rows={3} maxLength={500} value={communication.situation}
                onChange={(event) => setSituation(event.target.value)} disabled={!!busy} />
              <label htmlFor="contact-arrangement">后续安排<WorkRequiredMark /></label>
              <textarea id="contact-arrangement" required rows={3} maxLength={500} value={communication.arrangement}
                onChange={(event) => setArrangement(event.target.value)} disabled={!!busy} />
              <Button type="button" variant="outline" disabled={!!busy || !communicationReady}
                onClick={() => act('保存沟通进展', { type: 'contact', communication })}>保存沟通进展</Button>
            </div>
            <fieldset className="work-modes">
              <legend>处理方式</legend>
              <Button variant={remoteSelected && !appointmentOpen ? 'default' : 'outline'}
                disabled={!!busy} onClick={() => { setAppointmentOpen(false); setRemote(true); }}>远程处理</Button>
              <Button variant={appointmentOpen && !transferOpen ? 'default' : 'outline'}
                disabled={!!busy} onClick={() => openAppointment(false)}>预约上门</Button>
              <Button variant={appointmentOpen && transferOpen && !externalOpen ? 'default' : 'outline'}
                disabled={!!busy} onClick={() => openAppointment(true)}>内部转派</Button>
              <Button variant={appointmentOpen && externalOpen ? 'default' : 'outline'}
                disabled={!!busy} onClick={openExternalRequest}>申请外派</Button>
            </fieldset>
          </>}
          {onsite && ticket.communication && <dl className="work-fields work-result-entry">
            <div><dt>联系情况</dt><dd>{ticket.communication.situation}</dd></div>
            <div><dt>后续安排</dt><dd>{ticket.communication.arrangement}</dd></div>
          </dl>}
          {ticket.canHandle && onsite && !ticket.checkIn && <div className="work-step-actions work-reschedule">
            <Button variant="outline" disabled={!!busy} aria-expanded={appointmentOpen && !transferOpen} onClick={() => {
              setCancelOpen(false);
              if (!appointmentOpen && ticket.appointment) {
                const start = new Date(ticket.appointment.start);
                setVisitTime(chinaDate.format(start) + 'T' + chinaTime.format(start));
              }
              setVisitTarget('');
              setTransferOpen(false);
              setVisitNote('');
              setAppointmentOpen(!appointmentOpen || transferOpen);
            }}>{appointmentOpen && !transferOpen ? '取消调整' : ticket.appointment ? '调整预约' : '预约上门'}</Button>
            <Button variant="outline" disabled={!!busy} aria-expanded={appointmentOpen && transferOpen && !externalOpen}
              onClick={() => { setCancelOpen(false); openAppointment(true); }}>内部转派</Button>
            <Button variant="outline" disabled={!!busy} aria-expanded={appointmentOpen && externalOpen}
              onClick={openExternalRequest}>申请外派</Button>
            {ticket.appointment && <Button variant="outline" disabled={!!busy} aria-expanded={cancelOpen} onClick={() => {
              setAppointmentOpen(false);
              setCancelOpen(!cancelOpen);
            }}>{cancelOpen ? '返回上门处理' : '取消上门预约'}</Button>}
          </div>}
          {ticket.canHandle && cancelOpen && <form className="work-form work-resolution-form" onSubmit={(event) => {
            event.preventDefault();
            void act('取消预约', { type: 'cancelVisit', reason: cancelReason });
          }}>
            <p className="work-muted">取消后工单回到接单处理，可重新预约或改为远程处理。</p>
            <label htmlFor="cancel-reason">取消原因<WorkRequiredMark /></label>
            <textarea id="cancel-reason" required rows={2} maxLength={300} value={cancelReason} disabled={!!busy}
              onChange={(event) => setCancelReason(event.target.value)} />
            <Button type="submit" variant="destructive" disabled={!!busy || !cancelReason.trim()}>确认取消预约</Button>
          </form>}
          {ticket.canHandle && appointmentOpen && !transferOpen && <form className="work-form work-resolution-form" onSubmit={saveAppointment}>
            <h3>{ticket.appointment ? '调整上门时间' : '登记上门预约'}</h3>
            <label htmlFor="visit-time">预约上门时间（北京时间）<WorkRequiredMark /></label>
            <input id="visit-time" type="datetime-local" required value={visitTime} disabled={!!busy} onChange={(event) => setVisitTime(event.target.value)} />
            <Button type="submit" disabled={!!busy || !visitTime || (!onsite && !communicationReady)}>提交上门预约</Button>
          </form>}
          {ticket.canHandle && appointmentOpen && externalOpen && <form className="work-form work-resolution-form" onSubmit={submitTransfer}>
            <h3>申请外派上门</h3>
            {ticket.externalCoordinator ? <>
              <p className="work-muted">工单将交给 {ticket.externalCoordinator}，由其安排外派服务商和人员。{ticket.appointment ? '提交后原预约将取消。' : ''}</p>
              <label htmlFor="external-note">外派说明<WorkRequiredMark /></label>
              <textarea id="external-note" required maxLength={300} rows={3} disabled={!!busy} value={visitNote}
                onChange={(event) => setVisitNote(event.target.value)} />
              <Button type="submit" disabled={!!busy || !visitNote.trim() || (!onsite && !communicationReady)}>提交外派申请</Button>
            </> : <p className="work-muted">外派协调员暂不可用，请联系管理员。</p>}
          </form>}
          {(ticket.canAssignExternal || (ticket.canHandle && appointmentOpen && transferOpen && !externalOpen)) && <form className="work-form work-resolution-form" onSubmit={submitTransfer}>
            <h3>{coordinating ? '外派上门派单' : '内部转派上门'}</h3>
            <p className="work-muted">{ticket.appointment ? '转派后原预约会取消，新处理人接单后重新预约。' :
              '转派后由新处理人接单，并和客户预约上门时间。'}</p>
            {providers.length ? <>
              {coordinating ? <><label htmlFor="visit-provider">外派服务商<WorkRequiredMark /></label>
              <SearchableOptionSelect
                value={visitProvider}
                disabled={!!busy}
                ariaLabel="外派服务商"
                placeholder="请选择服务商"
                emptyText="暂无可选服务商"
                options={providers}
                onChange={(value) => {
                  setVisitProvider(value);
                  setVisitTarget('');
                }}
              /></> : <p className="work-muted">所属服务商 · {selectedProvider?.name}</p>}
              <label htmlFor="visit-target">上门人员<WorkRequiredMark /></label>
              <SearchableOptionSelect
                value={visitTarget}
                disabled={!!busy || !selectedProvider}
                ariaLabel="上门人员"
                placeholder={selectedProvider ? '请选择上门人员' : '请先选择服务商'}
                emptyText="暂无可选上门人员"
                options={transferPeople}
                onChange={setVisitTarget}
              />
              <label htmlFor="visit-note">{coordinating ? '派单留言（选填）' : <>转派说明<WorkRequiredMark /></>}</label>
              <textarea id="visit-note" required={!coordinating} maxLength={300} rows={3} disabled={!!busy} value={visitNote}
                placeholder="给接单人留言，例如现场情况、待处理事项或注意事项"
                onChange={(event) => setVisitNote(event.target.value)} />
              <Button type="submit" disabled={!!busy || !selectedProvider || !visitTarget ||
                (!coordinating && (!visitNote.trim() || (!onsite && !communicationReady)))}>
                {coordinating ? '确认外派' : '确认内部转派'}
              </Button>
            </> : <p className="work-muted">{coordinating ? '暂无可外派人员。' : '同服务商下暂无可内部转派的人员。'}</p>}
          </form>}
          {ticket.canHandle && <>
            {onsite && !!ticket.appointment && !appointmentOpen && !cancelOpen && <div className="work-checkin">
              {ticket.checkIn ? <p><ClipboardCheck size={19} />已到场打卡 · {time(ticket.checkIn.at)}{ticket.checkIn.pilot ? ' · 试点定位' : ' · 距签到地址 ' + ticket.checkIn.distance + ' 米'}</p> :
                <><Button variant="outline" disabled={!!busy || !ticket.canCheckIn || !ticket.appointment} onClick={checkIn}><LocateFixed size={17} />{ticket.demo ? '使用演示位置打卡' : '上门打卡'}</Button>
                  {!ticket.canCheckIn && <p className="work-muted">{ticket.visit?.state === 'pending' ? '客户确认上门地址后可打卡。' : '项目尚未配置签到位置及范围。'}</p>}</>}
            </div>}
            {canFinish && !appointmentOpen && !cancelOpen && <form className="work-form work-resolution-form" onSubmit={submit}>
              <h3>填写处理结果</h3>
              <p className="work-muted">问题原因和解决方式会在办结后显示给客户。</p>
              <label htmlFor="cause">问题原因<WorkRequiredMark /></label>
              <textarea id="cause" required rows={3} maxLength={500} value={cause} disabled={!!busy} onChange={(event) => setCause(event.target.value)} />
              <label htmlFor="solution">解决方式<WorkRequiredMark /></label>
              <textarea id="solution" required rows={4} maxLength={1000} value={solution} disabled={!!busy} onChange={(event) => setSolution(event.target.value)} />
              <div className="work-photo-label" id="work-photo-label">处理照片{onsite ? <><WorkRequiredMark /><span className="sr-only">必填</span></> : '（选填）'}</div>
              <div className="work-photo-actions" role="group" aria-labelledby="work-photo-label">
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
              <Button type="submit" disabled={!!busy || (onsite ? !ticket.checkIn || !files.length : !communicationReady)}>提交结果并办结</Button>
            </form>}
          </>}
        </section>}
        <Feedback message={error} />
        {ticket.resolution && <section className="work-panel">
          <h2>处理结果</h2>
          <dl className="work-fields">
            <div><dt>问题原因</dt><dd>{ticket.resolution.cause}</dd></div>
            <div><dt>解决方式</dt><dd>{ticket.resolution.solution}</dd></div>
          </dl>
          <PhotoLinks files={ticket.photos} download={download} />
        </section>}
        {ticket.status === 'closed' && <CustomerRating rating={ticket.rating} refreshing={query.isFetching}
          refresh={() => void query.refetch()} error={query.isRefetchError ? notice(query.error) : undefined} />}
      </div>
      <aside className="work-column">
        <section className="work-panel">
          <h2>处理记录</h2>
          <ol className="work-history">
            {ticket.history.map((item) => <li key={item.id}>
              <strong>{item.label}</strong><time dateTime={item.at}>{time(item.at)}</time>
              <p>{item.actor}{item.note ? ' · ' + item.note : ''}</p>
              {item.communication && <dl className="work-fields work-result-entry">
                <div><dt>联系情况</dt><dd>{item.communication.situation}</dd></div>
                <div><dt>后续安排</dt><dd>{item.communication.arrangement}</dd></div>
              </dl>}
              {item.resolution && <dl className="work-fields work-result-entry">
                <div><dt>问题原因</dt><dd>{item.resolution.cause}</dd></div>
                <div><dt>解决方式</dt><dd>{item.resolution.solution}</dd></div>
              </dl>}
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
  const isProject = useMatch('/my-work-orders/:id/project');
  const [params, setParams] = useSearchParams();
  const demoStaffOptions = {
    'staff-chen': '陈工', 'staff-li': '李工', 'staff-coordinator': '外派协调员', 'staff-partner': '外派工程师',
  };
  const requestedStaff = params.get('demoStaff');
  const staff = requestedStaff && Object.prototype.hasOwnProperty.call(demoStaffOptions, requestedStaff)
    ? requestedStaff : 'staff-chen';
  const view = params.get('view');
  const tab = filters.find((item) => item.value === (view === 'history' ? 'closed' : view))?.value ?? 'waiting';
  const suffix = new URLSearchParams();
  if (tab !== 'waiting') suffix.set('view', tab);
  if (import.meta.env.DEV && staff !== 'staff-chen') suffix.set('demoStaff', staff);
  const query = suffix.size ? '?' + suffix.toString() : '';
  const [search, setSearch] = useState('');
  const list = useQuery({ queryKey: ['work-list', staff], queryFn: () => workList(staff), enabled: !id, retry: false });
  if (id && isProject) return <WorkProject id={id} staff={staff} back={myOrdersPath + '/' + id + query} />;
  if (id) return <WorkDetail key={id + staff} id={id} staff={staff} back={myOrdersPath + query} />;
  const orders = list.data?.orders ?? [];
  const counts = { waiting: 0, working: 0, visit: 0, closed: 0 };
  for (const order of orders) counts[orderTab(order)] += 1;
  const keyword = search.trim().toLowerCase();
  const filtered = orders.filter((order) => orderTab(order) === tab);
  const visible = filtered.filter((order) => !keyword ||
    [order.number, order.projectName, order.description].some((value) => value.toLowerCase().includes(keyword)));
  return <div className="work-page">
    <header className="work-heading">
      <div><h1>售后工单</h1></div>
      <div className="work-step-actions">
        <Button variant="outline" onClick={() => list.refetch()} disabled={list.isFetching}><RefreshCw size={16} />刷新</Button>
      </div>
    </header>
    {list.data?.demo && <div className="work-demo">
      <label htmlFor="demo-staff">演示处理人</label>
      <select id="demo-staff" value={staff} onChange={(event) => {
        setSearch('');
        setParams(event.target.value === 'staff-chen' ? {} : { demoStaff: event.target.value });
      }}>
        {Object.entries(demoStaffOptions).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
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
                if (item.value !== 'waiting') next.set('view', item.value);
                else next.delete('view');
                return next;
              })}>{item.label}{list.data && item.value !== 'closed' &&
                <span className="work-filter-count" aria-label={counts[item.value] + ' 张工单'}>{counts[item.value]}</span>}</Button>)}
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
              <Status status={order.status} historical={order.historical} awaitingVisit={order.awaitingVisit} /><ChevronRight size={17} />
            </Link>
          </li>)}
        </ul> : <p className="work-empty">{keyword ? '未找到匹配的工单' : '暂无' + filters.find((item) => item.value === tab)?.label + '工单'}</p>}
      </section>}
  </div>;
}
