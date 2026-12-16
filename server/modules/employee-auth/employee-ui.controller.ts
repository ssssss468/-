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
    ['dist/client/employee-ui/index.html', 'dist/client/employee-ui/assets'],
    ['dist/client/client/index.html', 'dist/client/assets'],
  ]) {
    try { return { html: await readFile(join(process.cwd(), html), 'utf8'), assets: resolve(process.cwd(), assets) }; }
    catch { /* Try the local build layout after the deployed layout. */ }
  }
  throw new NotFoundException('手机页面构建不存在');
}

/** Read-only published UI artifacts. No source maps, application files, environment or business records. */
@Controller('openapi/employee/ui')
export class EmployeeUiController {
  @Get()
  async manifest() {
    const { html, assets } = await publishedUi();
    const files = (await readdir(assets)).filter(name => assetName.test(name) && !name.includes('..'));
    return { version: createHash('sha256').update(html).digest('hex').slice(0, 20), html, files };
  }

  @Get('assets/:name')
  async asset(@Param('name') name: string, @Res() res: Response) {
    if (!assetName.test(name) || name.includes('..')) throw new NotFoundException();
    const { assets: directory } = await publishedUi();
    const file = resolve(directory, name);
    if (!file.startsWith(directory + sep)) throw new NotFoundException();
    let bytes: Buffer;
    try { bytes = await readFile(file); } catch { throw new NotFoundException(); }
    res.setHeader('Content-Type', mime(name));
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(bytes);
  }
}
