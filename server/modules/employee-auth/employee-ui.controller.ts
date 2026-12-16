import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import type { Response } from 'express';

const assetName = /^[a-z0-9][a-z0-9._-]{0,180}\.(?:js|css|svg|png|jpe?g|webp|gif|ico|woff2?|ttf)$/i;
const mime = (name: string) => name.endsWith('.js') ? 'application/javascript' :
  name.endsWith('.css') ? 'text/css' : name.endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream';

async function publishedUi() {
  for (const [html, assets] of [
    ['dist/client/index.html', 'client/assets'],
    ['dist/client/client/index.html', 'dist/client/assets'],
  ]) {
    try {
      const content = await readFile(join(process.cwd(), html), 'utf8');
      const assetBase = content.match(/https:\/\/lf-miaoda-static\.feishucdn\.com\/app_17jva2s4uvj\/[a-f0-9]{40}\/client\/assets\//)?.[0];
      return { html: content, assets: resolve(process.cwd(), assets), assetBase };
    }
    catch { /* Try the local build layout after the deployed layout. */ }
  }
  throw new NotFoundException('手机页面构建不存在');
}

/** Read-only published UI artifacts. No source maps, application files, environment or business records. */
@Controller('openapi/employee/ui')
export class EmployeeUiController {
  @Get()
  async manifest() {
    const { html, assets, assetBase } = await publishedUi();
    const candidates = assetBase ?
      [...html.matchAll(/\/assets\/([a-z0-9._-]+\.(?:js|css|svg|png|woff2?))/gi)].map(match => match[1]).concat('polyfills.js') :
      await readdir(assets);
    const files = [...new Set(candidates.filter(name => assetName.test(name) && !name.includes('..')))];
    return { version: createHash('sha256').update(html).digest('hex').slice(0, 20), html, files, assetBase };
  }

  @Get('assets/:name')
  async asset(@Param('name') name: string, @Res() res: Response) {
    if (!assetName.test(name) || name.includes('..')) throw new NotFoundException();
    const { assets: directory, assetBase } = await publishedUi();
    if (assetBase) {
      const response = await fetch(assetBase + encodeURIComponent(name), { redirect: 'error', signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new NotFoundException();
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > 20 * 1024 * 1024) throw new NotFoundException();
      res.setHeader('Content-Type', mime(name));
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.send(bytes);
    }
    const file = resolve(directory, name);
    if (!file.startsWith(directory + sep)) throw new NotFoundException();
    let bytes: Buffer;
    try { bytes = await readFile(file); } catch { throw new NotFoundException(); }
    res.setHeader('Content-Type', mime(name));
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(bytes);
  }
}
