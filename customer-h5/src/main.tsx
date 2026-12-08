import { StrictMode, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { toast, Toaster } from 'sonner';
import { ArrowLeft, ArrowRight, CalendarClock, Check, ChevronRight, ClipboardList, Clock3, Headset, MapPin, MessageSquareWarning, PackageCheck, Paperclip, Phone, Plus, ShieldCheck, Wrench, X } from 'lucide-react';
import { ApiError, categories, liveApi, statuses, type Category, type CustomerApi, type Project, type Session, type Ticket } from './api';
import { v4 as uuid } from 'uuid';
import './style.css';

const demo = import.meta.env.VITE_CUSTOMER_DEMO === 'true';
const apiPromise: Promise<CustomerApi> = demo ? import('./demo').then(({ demoApi }) => demoApi) : Promise.resolve(liveApi);
const phonePattern = /^1[3-9]\d{9}$/;
function dialablePhone(value: string) {
  const phone = value.replace(/[\s()-]/g, '');
  return /^\+?\d{7,15}$/.test(phone) ? phone : undefined;
}

const maxFiles = 3;
const maxSize = 10 * 1024 * 1024;
const imageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const formatTime = new Intl.DateTimeFormat('zh-CN', {
  month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Shanghai',
});
const time = (value: string) => formatTime.format(new Date(value));
const errorText = (error: unknown) => error instanceof ApiError ? error.message : '连接暂时不可用，请稍后重试。';

function useData<T>(load: () => Promise<T>, onExpired?: () => void, initial?: T) {
  const [value, setValue] = useState<T | undefined>(initial);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    let active = true;
    setError('');
    loader.current().then((data) => {
      if (active) setValue(data);
    }).catch((error) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 401 && onExpired) onExpired();
      else setError(errorText(error));
    });
    return () => { active = false; };
  }, [attempt, onExpired]);
  return { value, setValue, error, reload: () => setAttempt((value) => value + 1) };
}

function Message({ children }: { children: ReactNode }) {
  return children ? <p className="notice" role="alert">{children}</p> : null;
}

function Loading({ label, error, retry }: { label: string; error: string; retry: () => void }) {
  return <section className="panel loading" aria-live="polite">
    {error ? <><Message>{error}</Message><button className="quiet" onClick={retry}>重试</button></> : label}
  </section>;
}

function Login({ api, onLogin }: { api: CustomerApi; onLogin: (session: Session) => void }) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [remaining, setRemaining] = useState(0);
  const [busy, setBusy] = useState<'sms' | 'login'>();
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setRemaining((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  async function send() {
    setError('');
    setInfo('');
    if (!phonePattern.test(phone)) { setError('请输入已登记的 11 位手机号。'); return; }
    setBusy('sms');
    try {
      const result = await api.sendCode(phone);
      setRemaining(result.retryAfterSeconds);
      setInfo(demo ? '演示验证码为 123456。' : '验证码已发送，请查看手机短信。');
      codeRef.current?.focus();
    } catch (error) { setError(errorText(error)); }
    finally { setBusy(undefined); }
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (!phonePattern.test(phone) || !/^\d{6}$/.test(code)) {
      setError('请输入有效手机号和 6 位验证码。');
      return;
    }
    setBusy('login');
    try { onLogin(await api.login(phone, code)); }
    catch (error) { setError(errorText(error)); }
    finally { setBusy(undefined); }
  }

  return <main className="login-layout">
    <aside className="service-intro">
      <div className="intro-icon"><Headset size={27} /></div>
      <h1>项目报修与<br className="desktop-break" />进度查询</h1>
      <p>选择已关联的项目，提交故障信息，随时查看服务进度。</p>
      <ol className="intro-steps">
        <li><span><ClipboardList size={17} /></span>提交报修</li>
        <li><span><Headset size={17} /></span>服务人员处理</li>
        <li><span><Check size={17} /></span>查询处理结果</li>
      </ol>
    </aside>
    <form className="panel login-panel" onSubmit={login}>
      <h2>手机号登录</h2>
      <p className="muted">请使用在艾服务登记的手机号。</p>
      {demo && <p className="demo-credentials">演示手机号 <strong>13800138000</strong><br />演示验证码 <strong>123456</strong></p>}
      <label htmlFor="phone">手机号</label>
      <input id="phone" autoComplete="tel-national" inputMode="tel" maxLength={11} value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, ''))} placeholder="请输入手机号" />
      <label htmlFor="code">短信验证码</label>
      <div className="code-row">
        <input ref={codeRef} id="code" autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} placeholder="6 位验证码" />
        <button type="button" className="secondary" disabled={!!busy || remaining > 0} onClick={send}>{remaining ? remaining + ' 秒后重试' : busy === 'sms' ? '发送中…' : '获取验证码'}</button>
      </div>
      <Message>{error}</Message>
      {info && <p className="feedback" role="status">{info}</p>}
      <button type="submit" className="primary login-submit" disabled={!!busy}>{busy === 'login' ? '登录中…' : '登录'}<ArrowRight size={19} /></button>
      <p className="login-note"><ShieldCheck size={16} />登录后可查看本人提交的工单</p>
    </form>
  </main>;
}

const futureServices = [
  { label: '服务电话', icon: Phone },
  { label: '故障排查', icon: Wrench },
  { label: '投诉电话', icon: MessageSquareWarning },
  { label: '返厂维修', icon: PackageCheck },
];

function ServiceHome({ api, onExpired, logout, loggingOut }: {
  api: CustomerApi;
  onExpired: () => void;
  logout: () => void;
  loggingOut: boolean;
}) {
  const tickets = useData<Ticket[]>(() => api.tickets(), onExpired);
  const latest = tickets.value?.reduce<Ticket | undefined>((newest, ticket) =>
    !newest || Date.parse(ticket.updatedAt) > Date.parse(newest.updatedAt) ? ticket : newest, undefined);
  const update = latest?.timeline.at(-1);

  return <div className="service-home">
    <h1 className="visually-hidden">艾服务客户服务</h1>
    <div className="home-actions">
      <a className="home-action home-action-primary" href="#new">
        <span className="home-action-icon"><Plus size={23} /></span>
        <span><strong>填写工单</strong><small>选择项目并报修</small></span>
        <ArrowRight className="home-action-arrow" size={19} />
      </a>
      <a className="home-action home-action-secondary" href="#tickets">
        <span className="home-action-icon"><ClipboardList size={22} /></span>
        <span><strong>我的工单</strong><small>查看全部报修记录</small></span>
        <ArrowRight className="home-action-arrow" size={19} />
      </a>
    </div>
    <section className="panel home-progress" aria-labelledby="recent-title">
      <h2 id="recent-title"><Clock3 size={18} />最新工单进展</h2>
      <Message>{tickets.error}</Message>
      {latest ? <a className="latest-ticket" href={'#tickets/' + latest.id}>
        <div className="latest-ticket-heading">
          <strong>{latest.projectName}</strong>
          <span className={'badge ' + latest.status}>{statuses[latest.status]}</span>
        </div>
        <p className="latest-ticket-update">{update?.message || latest.description}</p>
        {latest.appointmentAt && <p className="latest-appointment"><CalendarClock size={15} />预约上门 · {time(latest.appointmentAt)}{latest.visit?.state === 'pending' && ' · 待确认上门信息'}</p>}
        <div className="latest-ticket-meta">
          <span>{latest.number} · {time(latest.updatedAt)} 更新</span>
          <span className="latest-ticket-link">查看详情<ChevronRight size={15} /></span>
        </div>
      </a> : tickets.error ? <button className="quiet" onClick={tickets.reload}>重新加载</button> :
        <p className="home-progress-empty" role="status">
          {tickets.value ? '提交工单后，可在这里查看最新进展。' : '正在获取最新工单进展…'}
        </p>}
    </section>
    <section className="panel home-services" aria-labelledby="services-title">
      <div className="home-services-heading"><h2 id="services-title">更多服务</h2><span>后续开放</span></div>
      <ul className="service-shortcuts">
        {futureServices.map(({ label, icon: Icon }) => <li key={label}><span><Icon size={19} /></span>{label}</li>)}
      </ul>
    </section>
    <footer className="home-footer">
      <button className="quiet" onClick={logout} disabled={loggingOut}>{loggingOut ? '正在退出…' : '退出登录'}</button>
    </footer>
  </div>;
}

function TicketForm({ api, session, onCreated, onExpired }: {
  api: CustomerApi;
  session: Session;
  onCreated: (ticket: Ticket) => void;
  onExpired: () => void;
}) {
  const projects = useData<Project[]>(() => api.projects(), onExpired);
  const [projectId, setProjectId] = useState('');
  const [contactName, setContactName] = useState(session.contactName ?? '');
  const [contactPhone, setContactPhone] = useState(session.phone ?? '');
  const [category, setCategory] = useState<Category>('设备故障');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const requestId = useRef<string | undefined>(undefined);
  const submitting = useRef(false);
  const feedbackId = 'customer-ticket-submit';

  function reportError(message: string) {
    setError(message);
    toast.error(message, { id: feedbackId, duration: Infinity, closeButton: true });
  }

  function addFiles(selection: FileList) {
    setError('');
    const added = Array.from(selection);
    if (files.length + added.length > maxFiles) { reportError('最多上传 3 张照片。'); return; }
    if (added.some((file) => !imageTypes.includes(file.type) && !(file.type === '' && /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)))) {
      reportError('请选择 JPG、PNG、WebP 或 HEIC/HEIF 格式的照片。'); return;
    }
    if (added.some((file) => file.size > maxSize)) { reportError('每张照片须在 10 MB 以内。'); return; }
    setFiles((current) => [...current, ...added]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    setError('');
    if (!projectId || !description.trim()) { reportError('请选择项目并填写故障描述。'); return; }
    const name = contactName.trim();
    const phone = contactPhone.trim();
    if (!name || !dialablePhone(phone)) {
      reportError('请填写联系人，并输入有效的手机号或座机号码（包含区号）。');
      return;
    }
    submitting.current = true;
    setBusy(true);
    toast.loading('正在提交工单…', { id: feedbackId, closeButton: false });
    try {
      requestId.current ??= uuid();
      const ticket = await api.createTicket({
        projectId, category, description: description.trim(),
        contact: { name, phone }, files, requestId: requestId.current,
      });
      toast.success('工单已提交', {
        id: feedbackId, description: '工单号 ' + ticket.number, duration: 5000, closeButton: true,
      });
      onCreated(ticket);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && onExpired) {
        reportError('登录已过期，请重新登录。');
        onExpired();
      } else {
        reportError(errorText(error));
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  if (!projects.value) return <Loading label="正在获取可报修项目…" error={projects.error} retry={projects.reload} />;
  if (!projects.value.length) return <section className="panel empty"><MapPin size={30} /><h2>暂无可报修项目</h2><p>请联系艾服务核对该手机号的项目报修权限。</p><button className="quiet" onClick={projects.reload}>重新加载</button></section>;

  const project = projects.value.find((entry) => entry.id === projectId);
  return <section className="panel page-panel">
    <div className="section-title"><span className="section-icon"><Plus size={22} /></span><h1>提交报修</h1></div>
    <form className="ticket-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <label htmlFor="project">报修项目</label>
        <select id="project" required value={projectId} onChange={(event) => setProjectId(event.target.value)}>
          <option value="" disabled>请选择项目</option>
          {projects.value.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}{entry.address ? ' · ' + entry.address : ''}</option>)}
        </select>
        {project?.address && <p className="field-hint"><MapPin size={15} />{project.address}</p>}
        <div className="contact-fields">
          <div>
            <label htmlFor="contact-name">联系人</label>
            <input id="contact-name" required autoComplete="name" maxLength={40} value={contactName}
              onChange={(event) => setContactName(event.target.value)} placeholder="请输入联系人姓名" />
          </div>
          <div>
            <label htmlFor="contact-phone">联系电话</label>
            <input id="contact-phone" type="tel" required autoComplete="tel" maxLength={24} value={contactPhone}
              onChange={(event) => setContactPhone(event.target.value)} placeholder="请输入手机号或座机号" />
          </div>
        </div>
        <p className="field-hint">可改填方便接听的现场联系人及电话。</p>
        <fieldset className="category">
          <legend>问题类型</legend>
          {categories.map((entry) => <label key={entry} className="chip"><input type="radio" name="category" checked={category === entry} onChange={() => setCategory(entry)} /><span>{entry}</span></label>)}
        </fieldset>
        <label htmlFor="description">故障描述</label>
        <textarea id="description" required rows={4} maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="例如：停车场出口道闸识别车牌后未抬杆。" />
        <div className="count">{description.length}/500</div>
        <label htmlFor="files" className="attachment-label">现场照片 <span className="muted">（选填）</span></label>
        <div className="file-pick">
          <Paperclip size={19} />选择照片
          <input id="files" type="file" accept={[...imageTypes, '.heic', '.heif'].join(',')} multiple onChange={(event) => {
            if (event.target.files?.length) addFiles(event.target.files);
            event.target.value = '';
          }} />
        </div>
        <p className="field-hint">最多 3 张，每张不超过 10 MB。</p>
        {files.length > 0 && <ul className="file-list">{files.map((file, index) => <li key={index}><span>{file.name}</span><button type="button" className="icon-button" aria-label={'移除 ' + file.name} onClick={() => setFiles((current) => current.filter((_, position) => position !== index))}><X size={17} /></button></li>)}</ul>}
        <Message>{error}</Message>
        <button className="primary submit" type="submit">{busy ? '正在提交…' : '提交工单'}<ArrowRight size={19} /></button>
      </fieldset>
    </form>
  </section>;
}

function TicketList({ api, onExpired, open }: { api: CustomerApi; onExpired: () => void; open: (id: string) => void }) {
  const tickets = useData<Ticket[]>(() => api.tickets(), onExpired);
  if (!tickets.value) return <Loading label="正在查询工单…" error={tickets.error} retry={tickets.reload} />;
  return <section className="panel page-panel">
    <div className="section-title spread"><span className="section-icon"><ClipboardList size={21} /></span><h1>我的工单</h1><button className="quiet" onClick={tickets.reload}>刷新</button></div>
    <Message>{tickets.error}</Message>
    {tickets.value.length === 0 && <p className="empty muted">暂无已提交工单</p>}
    <ul className="ticket-list">
      {tickets.value.map((ticket) => <li key={ticket.id}>
        <button className="ticket-row" onClick={() => open(ticket.id)}>
          <span className="ticket-row-main"><strong>{ticket.projectName}</strong><span>{ticket.description}</span><small>{ticket.number} · {time(ticket.createdAt)}</small></span>
          <span className={'badge ' + ticket.status}>{statuses[ticket.status]}</span><ChevronRight className="row-arrow" size={17} />
        </button>
      </li>)}
    </ul>
  </section>;
}

function Rating({ ticket, save }: { ticket: Ticket; save: (score: number, comment: string) => Promise<void> }) {
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  if (ticket.rating) return <section className="detail-section"><h2>我的评价</h2><p>{ticket.rating.score} / 5 分</p>{ticket.rating.comment && <p className="muted break-text">{ticket.rating.comment}</p>}</section>;
  return <form className="detail-section rating" onSubmit={async (event) => {
    event.preventDefault();
    if (busy || !score) return;
    setBusy(true);
    try { await save(score, comment.trim()); } finally { setBusy(false); }
  }}>
    <fieldset disabled={busy}>
      <legend>服务评价</legend>
      <div className="scores">{[1, 2, 3, 4, 5].map((value) => <label key={value} className="chip"><input type="radio" name="score" checked={score === value} onChange={() => setScore(value)} /><span>{value} 分</span></label>)}</div>
      <label htmlFor="comment">评价说明（选填）</label>
      <textarea id="comment" rows={2} maxLength={300} value={comment} onChange={(event) => setComment(event.target.value)} />
      <button className="secondary" disabled={!score}>{busy ? '提交中…' : '提交评价'}</button>
    </fieldset>
  </form>;
}

function isLocalDownload(value: string) {
  if (!value.startsWith('/')) return false;
  try { return new URL(value, location.origin).origin === location.origin; }
  catch { return false; }
}

function VisitConfirmationForm({ api, ticket, updated, onExpired }: {
  api: CustomerApi; ticket: Ticket; updated: (ticket: Ticket) => void; onExpired: () => void;
}) {
  const options = ticket.visitAddresses ?? [];
  const [choice, setChoice] = useState(options.find((entry) => entry.id === 'last')?.id ?? options[0]?.id ?? 'new');
  const [name, setName] = useState(ticket.contact?.name ?? '');
  const [phone, setPhone] = useState(ticket.contact?.phone ?? '');
  const [address, setAddress] = useState('');
  const [location, setLocation] = useState<{ latitude: number; longitude: number; accuracy: number }>();
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const needsLocation = !options.find((option) => option.id === choice)?.hasLocation;
  const feedbackId = 'confirm-visit-' + ticket.id;
  function report(message: string) {
    setError(message);
    toast.error(message, { id: feedbackId, duration: Infinity, closeButton: true });
  }
  function locate() {
    if (!navigator.geolocation) { report('当前浏览器无法定位，请用支持定位的手机打开。'); return; }
    setError('');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({ coords: { latitude, longitude, accuracy } }) => {
      setLocation({ latitude, longitude, accuracy });
      setLocating(false);
    }, () => {
      setLocating(false);
      report('无法获取现场位置，请开启定位后重试。');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !ticket.visitToken) return;
    if (!name.trim() || !dialablePhone(phone.trim())) { report('请填写联系人和有效的联系电话。'); return; }
    if (choice === 'new' && !address.trim()) { report('请填写完整的上门地址。'); return; }
    if (needsLocation && !location) { report('请在上门地址获取现场定位。'); return; }
    setBusy(true);
    setError('');
    toast.loading('正在确认上门信息…', { id: feedbackId });
    try {
      updated(await api.confirmVisit(ticket.id, { token: ticket.visitToken, choice, name: name.trim(), phone: phone.trim(),
        address: choice === 'new' ? address.trim() : undefined, ...(needsLocation ? location : undefined) }));
      toast.success('上门信息已确认', { id: feedbackId, duration: 5000, closeButton: true });
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) { onExpired(); report('登录已过期，请重新登录。'); }
      else report(errorText(failure));
    } finally { setBusy(false); }
  }

  return <form className="detail-section" onSubmit={submit}>
    <h2>确认上门信息</h2>
    <fieldset disabled={busy || locating}>
      <div className="contact-fields">
        <label>上门联系人<input required maxLength={40} value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label>联系电话<input required type="tel" maxLength={24} value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
      </div>
      <label htmlFor="visit-address-choice">选择上门地址</label>
      <select id="visit-address-choice" value={choice} onChange={(event) => { setChoice(event.target.value); setLocation(undefined); }}>
        {options.map((option) => <option key={option.id} value={option.id}>{option.label} · {option.address}</option>)}
        <option value="new">填写其他地址</option>
      </select>
      {choice === 'new' && <label>详细上门地址<input required maxLength={200} value={address}
        onChange={(event) => { setAddress(event.target.value); setLocation(undefined); }} /></label>}
      {needsLocation && <>
        <p className="field-hint">请在上门地址现场获取定位，服务人员到场后会按此位置打卡。</p>
        <button type="button" className="secondary" onClick={locate}>{locating ? '正在定位…' : location ? '重新获取现场定位' : '获取现场定位'}</button>
        {location && <p className="success" role="status">已获取现场定位</p>}
      </>}
      <Message>{error}</Message>
      <button type="submit" className="primary submit" disabled={busy || locating}>确认上门信息</button>
    </fieldset>
  </form>;
}

function TicketDetail({ api, id, onExpired, back, recent }: {
  api: CustomerApi; id: string; onExpired: () => void; back: () => void; recent?: Ticket;
}) {
  const details = useData<Ticket>(() => api.ticket(id), onExpired, recent);
  const [ratingError, setRatingError] = useState('');
  const ticket = details.value;
  if (!ticket) return <><button className="back quiet" onClick={back}><ArrowLeft size={17} />返回工单列表</button><Loading label="正在获取工单详情…" error={details.error} retry={details.reload} /></>;
  const servicePhone = dialablePhone(ticket.serviceContact?.phone ?? '');
  const cause = ticket.resolution?.cause?.trim();
  const solution = ticket.resolution?.solution?.trim();
  async function saveRating(score: number, comment: string) {
    setRatingError('');
    const feedbackId = 'customer-rating-' + id;
    toast.loading('正在提交评价…', { id: feedbackId, closeButton: false });
    try {
      details.setValue(await api.rateTicket(id, score, comment));
      toast.success('评价已提交', { id: feedbackId, duration: 5000, closeButton: true });
    } catch (error) {
      const expired = error instanceof ApiError && error.status === 401;
      const message = expired ? '登录已过期，请重新登录。' : errorText(error);
      toast.error(message, { id: feedbackId, duration: Infinity, closeButton: true });
      if (expired) onExpired();
      else setRatingError(message);
    }
  }
  return <>
    <button className="back quiet" onClick={back}><ArrowLeft size={17} />返回工单列表</button>
    {recent && <p className="success" role="status"><Check size={19} />工单已提交，可在这里查看处理进度。</p>}
    <section className="panel page-panel">
      <div className="section-title spread"><span className="section-icon"><ClipboardList size={21} /></span><h1>工单详情</h1><span className={'badge ' + ticket.status}>{statuses[ticket.status]}</span></div>
      <div className="ticket-summary"><strong>{ticket.projectName}</strong><span>{ticket.number} · {ticket.category}</span><p className="break-text">{ticket.description}</p>
        {ticket.contact && <p className="customer-contact">报修联系人 · {ticket.contact.name} · {ticket.contact.phone}</p>}
        {ticket.attachments.length > 0 && <ul className="file-list">{ticket.attachments.map((file, index) => <li key={index}><Paperclip size={15} />{file.url && isLocalDownload(file.url) ? <a href={file.url}>{file.name}</a> : <span>{file.name}</span>}</li>)}</ul>}
      </div>
      {ticket.appointmentAt && <p className="appointment"><CalendarClock size={18} />预约上门 · {time(ticket.appointmentAt)}{ticket.visit?.state === 'pending' && ' · 待确认'}</p>}
      {ticket.visitToken && <VisitConfirmationForm key={ticket.visitToken} api={api} ticket={ticket} updated={details.setValue} onExpired={onExpired} />}
      {ticket.visit?.contact && <section className="detail-section"><h2>已确认上门信息</h2>
        <p>{ticket.visit.contact.address}</p><p>{ticket.visit.contact.name} · {ticket.visit.contact.phone}</p>
      </section>}
      <section className="detail-section">
        <div className="spread"><h2>处理进度</h2><button className="quiet" onClick={details.reload}>刷新</button></div>
        <Message>{details.error}</Message>
        <div className="service-contact">
          <span className="service-contact-icon"><Headset size={19} /></span>
          <div className="service-contact-info">
            <span>接单服务人员</span>
            {ticket.serviceContact ? <strong>{ticket.serviceContact.name}</strong> :
              <p>{ticket.status === 'submitted' ? '接单后显示姓名和服务电话。' : '暂无可显示的人员信息。'}</p>}
            {ticket.serviceContact && (servicePhone ?
              <a href={'tel:' + servicePhone}><Phone size={15} />{ticket.serviceContact.phone}</a> :
              <p>暂无可拨打的服务电话。</p>)}
          </div>
        </div>
        <ol className="timeline">{ticket.timeline.map((event, index) => <li key={index}><div><strong>{statuses[event.status]}</strong><time dateTime={event.at}>{time(event.at)}</time></div>{event.message && <p className="break-text">{event.message}</p>}</li>)}</ol>
      </section>

      {Boolean(ticket.communications?.length) && <section className="detail-section" aria-labelledby="communications-title">
        <h2 id="communications-title">沟通记录和后续安排</h2>
        {ticket.communications?.map((entry, index) => <dl className="resolution" key={index}>
          <div><dt>联系后了解的情况 · {time(entry.at)}</dt><dd className="break-text">{entry.situation}</dd></div>
          <div><dt>后续安排</dt><dd className="break-text">{entry.arrangement}</dd></div>
        </dl>)}
      </section>}
      {(cause || solution) && <section className="detail-section" aria-labelledby="resolution-title">
        <h2 id="resolution-title">处理结果</h2>
        <dl className="resolution">
          {cause && <div><dt>问题原因</dt><dd className="break-text">{cause}</dd></div>}
          {solution && <div><dt>解决方式</dt><dd className="break-text">{solution}</dd></div>}
        </dl>
      </section>}
      {ticket.status === 'completed' && <><Rating ticket={ticket} save={saveRating} /><Message>{ratingError}</Message></>}
    </section>
  </>;
}

function App({ api }: { api: CustomerApi }) {
  const session = useData(() => api.session());
  const [route, setRoute] = useState(location.hash);
  const [created, setCreated] = useState<Ticket>();
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const onExpired = useRef(() => {
    session.setValue(null);
    setCreated(undefined);
  }).current;
  useEffect(() => {
    const navigate = () => {
      setRoute(location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  function goto(hash: string) {
    location.hash = hash;
    setRoute(location.hash);
    window.scrollTo(0, 0);
  }

  async function logout() {
    setLogoutError('');
    setLoggingOut(true);
    try { await api.logout(); onExpired(); goto(''); }
    catch (error) {
      if (error instanceof ApiError && error.status === 401) { onExpired(); goto(''); }
      else setLogoutError(errorText(error));
    } finally { setLoggingOut(false); }
  }

  const newTicket = route === '#new';
  const list = route === '#tickets';
  const detail = route.match(/^#tickets\/([a-zA-Z0-9_-]+)$/)?.[1];
  return <div className="shell">
    <Toaster position="top-center" theme="light" richColors closeButton
      mobileOffset={{ top: 'max(16px, env(safe-area-inset-top))', left: 16, right: 16 }} />
    <header className="header">
      <div className="brand"><span className="brand-icon"><Headset size={23} /></span><span><strong>艾服务</strong><small>客户服务</small></span></div>
    </header>
    {demo && <div className="demo-banner">浏览器演示 · 工单仅保存在当前浏览器</div>}
    {session.value?.workEnvironment === 'demo' && <div className="demo-banner">演示工单 · 仅供本机体验 · 飞书卡片仅在真实联调入口发送</div>}
    {session.value?.workEnvironment === 'pilot' && <div className="demo-banner">真实联调 · 测试工单会发给项目默认接单负责人</div>}
    <Message>{logoutError}</Message>
    {session.value === undefined ? <Loading label="正在检查登录状态…" error={session.error} retry={session.reload} /> :
      session.value === null ? <Login api={api} onLogin={(value) => { session.setValue(value); goto('home'); }} /> :
      <main className="workspace">
        {(list || newTicket) && <a className="back quiet" href="#home"><ArrowLeft size={17} />返回首页</a>}
        {detail ? <TicketDetail key={detail} api={api} id={detail} onExpired={onExpired} back={() => goto('tickets')} recent={created?.id === detail ? created : undefined} /> :
          list ? <TicketList api={api} onExpired={onExpired} open={(id) => goto('tickets/' + id)} /> :
          newTicket ? <TicketForm api={api} session={session.value} onExpired={onExpired} onCreated={(ticket) => { setCreated(ticket); goto('tickets/' + ticket.id); }} /> :
          <ServiceHome api={api} onExpired={onExpired} logout={logout} loggingOut={loggingOut} />}
      </main>}
  </div>;
}

const root = createRoot(document.getElementById('root')!);
void apiPromise.then((api) => root.render(<StrictMode><App api={api} /></StrictMode>)).catch(() => {
  root.render(<p role="alert">页面加载失败，请刷新重试。</p>);
});
