import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { authClient } from '@lark-apaas/client-toolkit/auth';
import { ArrowRight, CircleAlert, LoaderCircle, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { employeeApiBase, employeeRequest, isCustomerEvaluationPage, isEmployeePage, setEmployeeAuthMode } from './employee-http';
import { EmployeeAccountContext } from './EmployeeAccountContext';
import './employee-login.css';

const inFeishu = () => /(?:Lark|Feishu)\//i.test(navigator.userAgent);
const isDesktop = () => !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function LoginShell({ children }: { children: ReactNode }) {
  return <main className="employee-login">
    <div className="employee-login-content">
      <header className="employee-login-header">
        <div className="employee-login-brand" aria-hidden="true">艾</div>
        <span className="employee-login-name">艾服务</span>
      </header>
      {children}
      <footer className="employee-login-footer">
        <ShieldCheck size={16} aria-hidden="true" />
        <span>仅限已登记人员使用</span>
      </footer>
    </div>
  </main>;
}

export default function EmployeeAccessGate({ children }: { children: ReactNode }) {
  const location = useLocation();
  const portal = (window as unknown as { __platform__?: { employeePortal?: boolean } }).__platform__?.employeePortal === true;
  const applicable = !isCustomerEvaluationPage(location.pathname) && (portal || isEmployeePage(location.pathname));
  const [state, setState] = useState<'loading' | 'ready' | 'sms' | 'error'>('loading');
  const [enabled, setEnabled] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<'send' | 'login' | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [retry, setRetry] = useState(0);
  const [accountBusy, setAccountBusy] = useState(false);
  const [switching, setSwitching] = useState(false);
  const preferenceKey = 'aiservice-account:' + employeeApiBase();
  const smsMode = () => !isDesktop() && (sessionStorage.getItem(preferenceKey) !== null || !inFeishu());

  useEffect(() => {
    if (!remaining) return;
    const timer = window.setTimeout(() => setRemaining(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  useEffect(() => {
    let active = true;
    if (!applicable) { setEmployeeAuthMode(null); return; }
    setState('loading'); setError('');
    if (portal && (isDesktop() || inFeishu())) {
      const target = new URL('https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj' + location.pathname);
      target.search = window.location.search;
      target.hash = window.location.hash;
      window.location.replace(target.toString());
      return;
    }
    let mode: 'sms' | 'feishu';
    try {
      mode = smsMode() ? 'sms' : 'feishu';
      if (!isDesktop() && sessionStorage.getItem(preferenceKey) === 'signed-out') {
        setEmployeeAuthMode(null); setEnabled(true); setState('sms'); return;
      }
    } catch {
      setError('浏览器无法保存账号状态，请允许本地存储后重试'); setState('error'); return;
    }
    employeeRequest('session?mode=' + mode).then(result => {
      if (!active) return;
      setEnabled(result.enabled === true);
      if (!result.enabled) {
        if (portal) throw new Error('手机登录服务正在准备，请稍后重试');
        setEmployeeAuthMode(null); setState('ready'); return;
      }
      if (result.authenticated) {
        setEmployeeAuthMode(mode, result.uploadPrefix); setState('ready');
        const current = new URL(window.location.href);
        if (current.searchParams.has('_ais_feishu_attempt')) {
          current.searchParams.delete('_ais_feishu_attempt');
          window.history.replaceState(window.history.state, '', current.toString());
        }
      } else if (mode === 'sms') {
        setEmployeeAuthMode(null); setState('sms');
      } else {
        const target = new URL(window.location.href);
        if (target.searchParams.has('_ais_feishu_attempt')) throw new Error('暂未取得飞书身份，请重新使用飞书登录');
        target.searchParams.set('_ais_feishu_attempt', '1');
        authClient.session.redirectToLogin({ returnUrl: target.toString() });
      }
    }).catch(reason => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : '登录服务读取失败，请重试');
      setState(mode === 'sms' ? 'sms' : 'error');
    });
    return () => { active = false; };
  }, [applicable, location.pathname, retry]);

  useEffect(() => {
    const expired = () => {
      if (!applicable || !enabled) return;
      setEmployeeAuthMode(null); setCode('');
      setError('登录已过期，请重新登录后继续办理');
      setState(smsMode() ? 'sms' : 'error');
    };
    const receive = (event: MessageEvent) => {
      const frame = document.querySelector<HTMLIFrameElement>('iframe[title="交付工单移动端"]');
      if (event.origin === window.location.origin && event.source === frame?.contentWindow &&
        event.data?.type === 'employee:session-expired') expired();
    };
    window.addEventListener('employee-session-expired', expired);
    window.addEventListener('message', receive);
    return () => {
      window.removeEventListener('employee-session-expired', expired);
      window.removeEventListener('message', receive);
    };
  }, [applicable, enabled]);

  async function send() {
    if (busy || remaining) return;
    if (!/^1[3-9]\d{9}$/.test(phone)) { setError('请输入有效的11位手机号'); return; }
    setBusy('send'); setError(''); setMessage('');
    try {
      const result = await employeeRequest('send', { phone });
      setRemaining(result.retryAfterSeconds ?? 60);
      setMessage(result.message || '验证码请求已提交，请查看手机短信');
    } catch (reason) { setError(reason instanceof Error ? reason.message : '验证码发送失败，请重试'); }
    finally { setBusy(null); }
  }

  async function login(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!/^1[3-9]\d{9}$/.test(phone) || !/^\d{4}$/.test(code)) {
      setError('请输入有效手机号和4位验证码'); return;
    }
    setBusy('login'); setError('');
    try {
      await employeeRequest('login', { phone, code });
      const session = await employeeRequest('session?mode=sms');
      if (!session.authenticated) throw new Error('登录会话未能保存，请检查浏览器Cookie设置后重试');
      sessionStorage.setItem(preferenceKey, 'sms');
      setEnabled(true); setCode(''); setState('loading');
      window.location.replace(window.location.href);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '登录失败，请重试'); }
    finally { setBusy(null); }
  }

  if (!applicable) return children;
  if (state === 'ready') return <EmployeeAccountContext.Provider value={{
    busy: accountBusy, error,
    login: () => {
      setError(''); setMessage(''); setCode(''); setPhone('');
      setSwitching(true); setState('sms');
    },
    logout: async () => {
      if (accountBusy) return;
      setAccountBusy(true); setError('');
      try {
        await employeeRequest('logout', {});
        setEmployeeAuthMode(null); setCode(''); setPhone(''); setSwitching(false); setState('sms');
        sessionStorage.setItem(preferenceKey, 'signed-out');
        window.location.replace(window.location.href);
      } catch (reason) { setError(reason instanceof Error ? reason.message : '退出失败，请重试'); }
      finally { setAccountBusy(false); }
    },
  }}>{children}</EmployeeAccountContext.Provider>;
  if (state === 'loading') return <LoginShell>
    <section className="employee-login-state" role="status">
      <LoaderCircle className="employee-login-spinner" size={28} aria-hidden="true" />
      <h1>正在为你连接</h1><p>正在确认登录状态，请稍候</p>
    </section>
  </LoginShell>;
  if (state === 'error') return <LoginShell>
    <section className="employee-login-state">
      <CircleAlert size={28} aria-hidden="true" />
      <h1>暂时无法登录</h1><p role="alert">{error}</p>
    <Button className="employee-login-submit" onClick={() => {
      const current = new URL(window.location.href); current.searchParams.delete('_ais_feishu_attempt');
      window.history.replaceState(window.history.state, '', current.toString());
      setRetry(value => value + 1);
    }}>重新尝试</Button>
    </section>
  </LoginShell>;
  return <LoginShell>
    <div className="employee-login-intro">
      <h1>欢迎使用艾服务</h1>
      <p className="employee-login-description">登录后，继续办理工单</p>
    </div>
    <section className="employee-login-panel" aria-labelledby="employee-login-title">
    <h2 id="employee-login-title">手机号登录</h2>
    <p className="employee-login-panel-note">使用人员资料中登记的手机号</p>
    <form onSubmit={login} aria-busy={!!busy}>
      <div className="employee-login-field">
      <label htmlFor="employee-phone">手机号</label>
      <Input id="employee-phone" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={11}
        value={phone} disabled={!!busy} onChange={event => {
          setPhone(event.target.value.replace(/\D/g, '')); setCode(''); setMessage(''); setError('');
        }} placeholder="请输入11位手机号" required />
      </div>
      <div className="employee-login-field">
      <label htmlFor="employee-code">短信验证码</label>
      <div className="employee-code-row">
        <Input id="employee-code" inputMode="numeric" autoComplete="one-time-code" maxLength={4}
          value={code} disabled={!!busy} onChange={event => { setCode(event.target.value.replace(/\D/g, '')); setError(''); }}
          placeholder="4位验证码" required />
        <Button className="employee-login-send" type="button" variant="ghost" disabled={!!busy || remaining > 0} onClick={send}>
          {remaining ? `${remaining}秒后重发` : busy === 'send' ? '发送中…' : '获取验证码'}
        </Button>
      </div>
      </div>
      {message && <p className="employee-login-message" role="status">{message}</p>}
      {error && <p className="employee-login-error" role="alert"><CircleAlert size={16} aria-hidden="true" />{error}</p>}
      <Button className="employee-login-submit" type="submit" disabled={!!busy}>
        {busy === 'login' ? <LoaderCircle className="employee-login-spinner" aria-hidden="true" /> : null}
        {busy === 'login' ? '登录中…' : '登录并继续'}
        {!busy && <ArrowRight aria-hidden="true" />}
      </Button>
    </form>
    {switching && <Button type="button" variant="ghost" className="mt-3 min-h-11 w-full" disabled={!!busy}
      onClick={() => { setError(''); setMessage(''); setCode(''); setSwitching(false); setState('ready'); }}>返回当前账号</Button>}
    <p className="employee-login-help">手机号未登记或收不到验证码？<br />请联系管理员核对人员资料</p>
    </section>
  </LoginShell>;
}
