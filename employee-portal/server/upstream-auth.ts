import { ServiceUnavailableException } from '@nestjs/common';

let source: string | undefined;
let grants: { key: string; method: string; path: RegExp }[] = [];

export function upstreamKey(method: string, path: string) {
  const configured = process.env.EMPLOYEE_PORTAL_KEYRING ||
    Array.from({ length: 6 }, (_, index) => process.env['EMPLOYEE_PORTAL_KEYRING_' + (index + 1)] || '').join('') || undefined;
  if (!configured) {
    const fallback = process.env.EMPLOYEE_PORTAL_API_KEY;
    if (!fallback) throw new ServiceUnavailableException('手机服务尚未接通');
    return fallback;
  }
  if (configured !== source) {
    const next: typeof grants = [];
    try {
      const parsed = JSON.parse(configured) as { keys?: { key: string; routes: string[] }[] };
      if (!Array.isArray(parsed.keys) || !parsed.keys.length || parsed.keys.length > 10) throw Error();
      for (const entry of parsed.keys) {
        if (typeof entry.key !== 'string' || !entry.key || !Array.isArray(entry.routes) || entry.routes.length > 100) throw Error();
        for (const route of entry.routes) {
          const [verb, template, extra] = route.split(' ');
          if (extra || !/^(?:GET|POST|PUT|PATCH|DELETE)$/.test(verb) ||
            !/^\/openapi\/employee\/[a-z0-9/:_-]+$/i.test(template)) throw Error();
          const pattern = template.split('/').map(segment => segment.startsWith(':') ? '[^/]+' : segment).join('/');
          next.push({ key: entry.key, method: verb, path: new RegExp('^' + pattern + '/?$') });
        }
      }
    } catch { throw new ServiceUnavailableException('手机服务权限配置无效'); }
    grants = next;
    source = configured;
  }
  const grant = grants.find(entry => entry.method === method && entry.path.test(path));
  if (!grant) throw new ServiceUnavailableException('该手机功能权限尚未接通');
  return grant.key;
}
