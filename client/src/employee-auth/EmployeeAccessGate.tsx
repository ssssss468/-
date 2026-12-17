import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { authClient } from '@lark-apaas/client-toolkit/auth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { employeeRequest, isEmployeePage, setEmployeeAuthMode } from './employee-http';
import './employee-login.css';

const inFeishu = () => /(?:Lark|Feishu)\//i.test(navigator.userAgent);

export default function EmployeeAccessGate({ children }: { children: ReactNode }) {
  const location = useLocation();
  const portal = (window as unknown as { __platform__?: { employeePortal?: boolean } }).__platform__?.employeePortal === true;
  const applicable = portal || isEmployeePage(location.pathname);
  const [state, setState] = useState<'loading' | 'ready' | 'sms' | 'error'>('loading');
  const [enabled, setEnabled] = useState(false);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<'send' | 'login' | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!remaining) return;
    const timer = window.setTimeout(() => setRemaining(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  useEffect(() => {
    let active = true;
    if (!applicable) { setEmployeeAuthMode(null); return; }
    setState('loading'); setError('');
    const mode = inFeishu() ? 'feishu' : 'sms';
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
        if (target.searchParams.has('_ais_feishu_attempt')) throw new Error('暂未取得飞书身份，请稍后重试或联系管理员');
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
      setState(inFeishu() ? 'error' : 'sms');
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
      setEnabled(true); setCode(''); setState('loading');
      window.location.replace(window.location.href);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '登录失败，请重试'); }
    finally { setBusy(null); }
  }

  if (!applicable) return children;
  if (state === 'ready') return <>
    {children}
    {enabled && !inFeishu() && location.pathname === '/delivery/m/start' &&
    <button className="employee-session-logout" type="button" onClick={async () => {
      try {
        await employeeRequest('logout', {});
        setEmployeeAuthMode(null); setCode(''); setState('loading');
        window.location.replace(window.location.href);
      } catch (reason) { setError(reason instanceof Error ? reason.message : '退出失败，请重试'); setState('error'); }
    }}>退出登录</button>}
  </>;
  if (state === 'loading') return <main className="employee-login"><p role="status">正在确认登录状态…</p></main>;
  if (state === 'error') return <main className="employee-login">
    <h1>艾服务</h1><p role="alert">{error}</p>
    <Button onClick={() => {
      const current = new URL(window.location.href); current.searchParams.delete('_ais_feishu_attempt');
      window.history.replaceState(window.history.state, '', current.toString());
      setRetry(value => value + 1);
    }}>重新尝试</Button>
  </main>;
  return <main className="employee-login">
    <div className="employee-login-brand" aria-hidden="true">艾</div>
    <h1>登录艾服务</h1><p className="employee-login-description">使用已登记的手机号登录，继续办理当前工单</p>
    <form onSubmit={login}>
      <label htmlFor="employee-phone">手机号</label>
      <Input id="employee-phone" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={11}
        value={phone} disabled={!!busy} onChange={event => {
          setPhone(event.target.value.replace(/\D/g, '')); setCode(''); setMessage('');
        }} placeholder="请输入手机号" required />
      <label htmlFor="employee-code">短信验证码</label>
      <div className="employee-code-row">
        <Input id="employee-code" inputMode="numeric" autoComplete="one-time-code" maxLength={4}
          value={code} disabled={!!busy} onChange={event => setCode(event.target.value.replace(/\D/g, ''))}
          placeholder="4位验证码" required />
        <Button type="button" variant="outline" disabled={!!busy || remaining > 0} onClick={send}>
          {remaining ? `${remaining}秒后重发` : busy === 'send' ? '发送中…' : '获取验证码'}
        </Button>
      </div>
      {message && <p role="status">{message}</p>}
      {error && <p className="employee-login-error" role="alert">{error}</p>}
      <Button className="employee-login-submit" type="submit" disabled={!!busy}>{busy === 'login' ? '登录中…' : '登录并继续'}</Button>
    </form>
    <p className="employee-login-help">手机号未登记或无法收码，请联系管理员核对人员资料。</p>
  </main>;
}
