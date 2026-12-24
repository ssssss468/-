export type EmployeeAuthMode = 'sms' | 'feishu' | null;
let mode: EmployeeAuthMode = null;
let uploadPrefix: string | null = null;
export const getEmployeeAuthMode = () => mode;
export const getEmployeeUploadPrefix = () => uploadPrefix;
export function setEmployeeAuthMode(next: EmployeeAuthMode, prefix?: string | null) {
  mode = next; uploadPrefix = next === 'sms' ? prefix ?? null : null;
}

export function employeeApiBase() {
  const platform = (window as unknown as { __platform__?: { employeePortal?: boolean; basename?: string } }).__platform__;
  if (platform?.employeePortal && /^\/app\/app_[a-z0-9]+\/?$/.test(platform.basename || ''))
    return platform.basename!.replace(/\/$/, '');
  return (process.env.CLIENT_BASE_PATH || '').replace(/\/$/, '');
}

export async function employeeRequest(path: string, body?: unknown) {
  const csrf = document.cookie.match(/(?:^|;\s*)suda-csrf-token=([^;]+)/)?.[1];
  const response = await fetch(employeeApiBase() + '/api/employee-auth/' + path, {
    credentials: 'include', cache: 'no-store', signal: AbortSignal.timeout(15000),
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      accept: 'application/json',
      ...(csrf ? { 'x-suda-csrf-token': decodeURIComponent(csrf) } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok || !payload || typeof payload !== 'object') {
    const error = payload as { error?: { message?: string }; message?: string } | null;
    throw new Error(error?.error?.message || error?.message || '登录服务暂时不可用，请重试');
  }
  return payload as { enabled?: boolean; authenticated?: boolean; retryAfterSeconds?: number; message?: string; uploadPrefix?: string | null };
}

export function isCustomerEvaluationPage(path: string) {
  return /^\/delivery\/construction-acceptance\/[^/]+\/[^/]+$/.test(path) ||
    /^\/delivery\/m\/debugging-acceptance\/[^/]+\/[^/]+$/.test(path);
}

export function isEmployeePage(path: string) {
  return path === '/delivery/m' || path === '/delivery/m/home' || path === '/delivery/m/start' || path === '/delivery/m/create' ||
    path === '/delivery/m/mine' || path === '/delivery/m/license' || /^\/delivery\/m\/(?:work|tickets|mine)\//.test(path) ||
    /^\/delivery\/(?:associate|provider-assignment|construction-review|debugging-review|debugging-transfer|debugging-briefing)\//.test(path) ||
    /^\/delivery\/debugging-assist(?:\/|$)/.test(path) ||
    /^\/my-work-orders(?:\/|$)/.test(path);
}
