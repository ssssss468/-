import './mobile.css';
import { useEffect, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';

export interface CustomerEvaluationSession {
  phone: string;
  auth: string;
  expiresAt: number;
}

interface CustomerEvaluationLoginResponse {
  token: string;
  phone: string;
  expiresAt: number;
}

interface CustomerEvaluationGateProps {
  kind: 'construction' | 'debugging';
  id: string;
  token: string;
  children: (session: CustomerEvaluationSession, onExpired: () => void) => ReactNode;
}

const PHONE_PATTERN = /^1[3-9]\d{9}$/;

export function isUnauthorizedError(error: unknown) {
  if (!error || typeof error !== 'object' || !('response' in error)) return false;
  const response = (error as { response?: { status?: unknown } }).response;
  return response?.status === 401;
}

function isRateLimitedError(error: unknown) {
  if (!error || typeof error !== 'object' || !('response' in error)) return false;
  const response = (error as { response?: { status?: unknown } }).response;
  return response?.status === 429;
}

export default function CustomerEvaluationGate({ kind, id, token, children }: CustomerEvaluationGateProps) {
  const storageKey = `aiservice-customer-evaluation:${kind}:${id}:${token}`;
  const readStored = (): CustomerEvaluationSession | null => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return null;
      const saved = JSON.parse(raw) as Partial<CustomerEvaluationSession>;
      if (
        typeof saved.phone === 'string' &&
        PHONE_PATTERN.test(saved.phone) &&
        typeof saved.auth === 'string' &&
        typeof saved.expiresAt === 'number' &&
        saved.expiresAt > Date.now()
      ) return { phone: saved.phone, auth: saved.auth, expiresAt: saved.expiresAt };
      window.localStorage.removeItem(storageKey);
      return null;
    } catch {
      return null;
    }
  };
  const [session, setSession] = useState<CustomerEvaluationSession | null>(readStored);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [remaining, setRemaining] = useState(0);
  const [busy, setBusy] = useState<'send' | 'login' | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!remaining) return;
    const timer = window.setTimeout(() => setRemaining(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  const clearSession = () => {
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Storage may be unavailable in private browsing; the in-memory session still clears.
    }
    setSession(null);
    setCode('');
    setError('登录已失效，请重新验证手机号');
  };

  const sendCode = async () => {
    if (busy || remaining) return;
    if (!PHONE_PATTERN.test(phone.trim())) {
      setError('请输入有效的11位手机号');
      return;
    }
    setBusy('send');
    setError('');
    setMessage('');
    try {
      const response = await axiosForBackend<{ retryAfterSeconds?: number; message?: string }>({
        url: '/api/employee-auth/customer-eval/auth/send',
        method: 'POST',
        data: { phone: phone.trim() },
        meta: { autoJumpToLogin: false },
      });
      setRemaining(response.data.retryAfterSeconds ?? 60);
      setMessage(response.data.message || '验证码已发送，请查收短信');
    } catch (reason) {
      if (isRateLimitedError(reason)) setRemaining(60);
      setError(getErrorMessage(reason, '验证码发送过于频繁，请稍后再试'));
    } finally {
      setBusy(null);
    }
  };

  const login = async () => {
    if (busy) return;
    const normalizedPhone = phone.trim();
    const normalizedCode = code.trim();
    if (!PHONE_PATTERN.test(normalizedPhone) || !/^\d{6}$/.test(normalizedCode)) {
      setError('请输入有效手机号和6位验证码');
      return;
    }
    setBusy('login');
    setError('');
    try {
      const response = await axiosForBackend<CustomerEvaluationLoginResponse>({
        url: '/api/employee-auth/customer-eval/auth/login',
        method: 'POST',
        data: { phone: normalizedPhone, code: normalizedCode, kind, id, token },
        meta: { autoJumpToLogin: false },
      });
      const next: CustomerEvaluationSession = {
        phone: response.data.phone,
        auth: response.data.token,
        expiresAt: response.data.expiresAt,
      };
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // Keep the in-memory session when storage is unavailable.
      }
      setSession(next);
      setMessage('');
    } catch (reason) {
      setError(getErrorMessage(reason, '手机号或验证码有误，请重试'));
    } finally {
      setBusy(null);
    }
  };

  if (session) return <>{children(session, clearSession)}</>;

  return (
    <main className="delivery-mobile customer-eval-gate">
      <div className="customer-eval-shell">
        <header className="customer-eval-brand">
          <span className="customer-eval-brand-mark" aria-hidden="true">艾</span>
          <span className="customer-eval-brand-name">艾服务</span>
        </header>
        <div className="customer-eval-intro">
          <h1>手机号验证</h1>
          <p>请输入手机号获取验证码，验证后填写客户评价。</p>
        </div>
        <form
          className="customer-eval-card"
          onSubmit={event => {
            event.preventDefault();
            void login();
          }}
        >
          <label className="customer-eval-field" htmlFor="customer-eval-phone">
            <span>手机号</span>
            <Input
              id="customer-eval-phone"
              aria-label="手机号"
              inputMode="tel"
              autoComplete="tel"
              maxLength={11}
              placeholder="请输入11位手机号"
              value={phone}
              onChange={event => setPhone(event.target.value.replace(/\D/g, ''))}
            />
          </label>
          <label className="customer-eval-field" htmlFor="customer-eval-code">
            <span>验证码</span>
            <span className="customer-eval-code-row">
              <Input
                id="customer-eval-code"
                aria-label="验证码"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="请输入6位验证码"
                value={code}
                onChange={event => setCode(event.target.value.replace(/\D/g, ''))}
              />
              <Button
                type="button"
                variant="outline"
                className="customer-eval-send"
                disabled={busy !== null || remaining > 0}
                onClick={() => void sendCode()}
              >
                {busy === 'send' && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                {remaining > 0 ? `${remaining}秒后重发` : busy === 'send' ? '发送中…' : '获取验证码'}
              </Button>
            </span>
          </label>
          {error ? <p className="customer-eval-error" role="alert">{error}</p> : null}
          {message ? <p className="customer-eval-message" role="status">{message}</p> : null}
          <Button type="submit" className="customer-eval-submit" disabled={busy !== null}>
            {busy === 'login' && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            {busy === 'login' ? '正在验证…' : '验证并登录'}
          </Button>
        </form>
        <p className="customer-eval-help">验证码仅用于本次客户评价身份验证</p>
      </div>
    </main>
  );
}
