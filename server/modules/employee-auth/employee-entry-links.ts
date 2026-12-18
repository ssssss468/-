const original = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';

export function employeeEntryLink(value: string): string {
  const configured = process.env.AISERVICE_EMPLOYEE_ENTRY_URL;
  if (!configured) return value;
  let portal: URL, source: URL;
  try { portal = new URL(configured); source = new URL(value); } catch { return value; }
  if (portal.protocol !== 'https:' || !/(^|\.)feishuapp\.com$/.test(portal.hostname) ||
    !/^\/app\/app_[a-z0-9]+\/?$/.test(portal.pathname) || portal.search || portal.hash || portal.username || portal.password) return value;
  if (source.origin === 'https://applink.feishu.cn' && source.pathname === '/client/web_url/open') {
    const inner = source.searchParams.get('url');
    if (!inner) return value;
    const changed = employeeEntryLink(inner);
    if (changed === inner) return value;
    source.searchParams.set('url', changed);
    return source.toString();
  }
  if (!value.startsWith(original + '/')) return value;
  const suffix = source.pathname.slice(new URL(original).pathname.length);
  const employee = /^\/delivery\/m(?:$|\/(?:home|start|create)$|\/(?:work|tickets)\/)/.test(suffix) ||
    /^\/delivery\/(?:associate|provider-assignment|construction-review|debugging-review|debugging-transfer)\//.test(suffix) ||
    /^\/delivery\/debugging-assist(?:\/|$)/.test(suffix) || /^\/my-work-orders(?:\/|$)/.test(suffix);
  return employee ? portal.origin + portal.pathname.replace(/\/$/, '') + suffix + source.search + source.hash : value;
}

export function employeeEntryCard(value: unknown): unknown {
  if (typeof value === 'string') return employeeEntryLink(value);
  if (Array.isArray(value)) return value.map(employeeEntryCard);
  if (value && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    const mapped = Object.fromEntries(Object.entries(source).map(([key, entry]) => [key, employeeEntryCard(entry)]));
    if (source.tag === 'button' && typeof source.url === 'string' && source.url.startsWith(original + '/')) {
      const target = new URL('https://applink.feishu.cn/client/web_url/open');
      target.searchParams.set('mode', 'window');
      target.searchParams.set('url', source.url);
      delete mapped.url;
      mapped.multi_url = { url: employeeEntryLink(source.url), pc_url: target.toString() };
    }
    return mapped;
  }
  return value;
}
