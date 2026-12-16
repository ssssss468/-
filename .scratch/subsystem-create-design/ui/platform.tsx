export async function request(config: { url: string; method?: string; params?: Record<string, unknown>; data?: unknown }) {
  const url = new URL(config.url, location.origin);
  for (const [key, value] of Object.entries(config.params ?? {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  const response = await fetch(url, {
    method: config.method ?? 'GET',
    headers: { 'content-type': 'application/json' },
    body: config.data === undefined ? undefined : JSON.stringify(config.data),
  });
  const data = await response.json();
  if (!response.ok) throw { response: { status: response.status, data }, message: data.message };
  return { data };
}
export const axiosForBackend = Object.assign(request, {
  get: (url: string, options?: { params?: Record<string, unknown> }) => request({ url, ...options }),
  post: (url: string, data: unknown) => request({ url, data, method: 'POST' }),
  put: (url: string, data: unknown) => request({ url, data, method: 'PUT' }),
});
export function display(row: { values: Record<string, unknown>; labels?: Record<string, string[]> }, key: string) {
  const value = row.values[key];
  return Array.isArray(value) ? value.join('、') || '—' : String(value ?? '') || '—';
}
import type { ReactNode } from 'react';
export const resolveAppUrl = (url: string) => url;
export const UniversalLink = ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>;
export const UserDisplay = () => <span>隔离调试人员</span>;
export const getDefaultBucketId = () => 'isolated';
export const getDataloom = async () => { throw Error('此夹具不上传附件'); };
export const locateForCheckin = async () => { throw Error('此夹具不提供定位'); };
