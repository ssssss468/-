import { ServiceUnavailableException } from '@nestjs/common';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { upstreamKey } from './upstream-auth';

const main = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/openapi/employee/ui';
const namePattern = /^[a-z0-9][a-z0-9._-]{0,180}\.(?:js|css|svg|png|jpe?g|webp|gif|ico|woff2?|ttf)$/i;
interface Version { version: string; html: string; files: Map<string, Buffer>; view: string }
const versions = new Map<string, Version>();
const loading = new Map<string, Promise<Version>>();

async function remote(path = '') {
  const key = upstreamKey('GET', '/openapi/employee/ui' + path);
  return fetch(main + path, { headers: { Authorization: 'Bearer ' + key }, redirect: 'error', signal: AbortSignal.timeout(30000) });
}

export async function currentUi(basePath: string): Promise<Version> {
  const response = await remote();
  if (!response.ok) throw new ServiceUnavailableException('手机页面正在更新，请稍后重试');
  const envelope = await response.json() as { data?: unknown };
  const manifest = (envelope.data ?? envelope) as { version?: string; html?: string; files?: string[]; assetBase?: string };
  if (!manifest.version || !/^[a-f0-9]{20}$/.test(manifest.version) || !manifest.html ||
    manifest.html.length > 200000 || !Array.isArray(manifest.files) || !manifest.files.length || manifest.files.length > 150 ||
    manifest.files.some(name => !namePattern.test(name) || name.includes('..'))) throw new ServiceUnavailableException('手机页面版本无效，请联系管理员');
  const cached = versions.get(manifest.version);
  if (cached) return cached;
  const pending = loading.get(manifest.version);
  if (pending) return pending;
  if (manifest.assetBase && !/^https:\/\/lf-miaoda-static\.feishucdn\.com\/app_17jva2s4uvj\/[a-f0-9]{40}\/client\/assets\/$/.test(manifest.assetBase))
    throw new ServiceUnavailableException('手机页面资源地址无效');
  const version = manifest.version, html = manifest.html, names = manifest.files;
  const operation = (async () => {
    const files = new Map<string, Buffer>();
    const prefix = basePath + '/employee-ui/' + version + '/';
    await Promise.all(names.map(async name => {
      const asset = await remote('/assets/' + encodeURIComponent(name));
      if (!asset.ok) throw new ServiceUnavailableException('手机页面版本切换中，请重新打开');
      let bytes = Buffer.from(await asset.arrayBuffer());
      if (bytes.length > 20 * 1024 * 1024) throw new ServiceUnavailableException('手机页面资源过大');
      if (name.endsWith('.css')) bytes = Buffer.from(bytes.toString('utf8').replaceAll(manifest.assetBase || '/assets/', prefix));
      files.set(name, bytes);
    }));
    if ([...files.values()].reduce((sum, bytes) => sum + bytes.length, 0) > 40 * 1024 * 1024)
      throw new ServiceUnavailableException('手机页面资源过大');
    const rewritten = html.replaceAll(manifest.assetBase || '/assets/', prefix).replace(/<title>[^<]*<\/title>/i, '<title>艾服务</title>');
    const directory = join(tmpdir(), 'aiservice-employee-ui');
    await mkdir(directory, { recursive: true });
    const view = join(directory, version + '.html');
    await writeFile(view, rewritten, 'utf8');
    const entry = { version, html: rewritten, files, view };
    versions.set(version, entry);
    if (versions.size > 2) versions.delete(versions.keys().next().value!);
    return entry;
  })().finally(() => loading.delete(version));
  loading.set(version, operation);
  return operation;
}

export async function uiAsset(version: string, name: string, basePath: string) {
  if (!/^[a-f0-9]{20}$/.test(version) || !namePattern.test(name) || name.includes('..')) return null;
  if (!versions.has(version)) await currentUi(basePath);
  const bytes = versions.get(version)?.files.get(name);
  if (!bytes) return null;
  const type = name.endsWith('.js') ? 'application/javascript' : name.endsWith('.css') ? 'text/css' :
    name.endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream';
  return { bytes, type };
}
