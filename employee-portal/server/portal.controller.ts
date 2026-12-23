import {
  All, Body, Controller, Get, HttpException, Req, Res, ServiceUnavailableException,
  UploadedFiles, UseInterceptors, Param, NotFoundException, CanActivate, ExecutionContext, Injectable, UseGuards,
} from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { safeStringify } from '@lark-apaas/fullstack-nestjs-core';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Request, Response } from 'express';
import { currentUi, uiAsset } from './ui-cache';
import { upstreamKey } from './upstream-auth';

const main = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const cookieName = 'aiservice_employee';
type Upload = { buffer: Buffer; fieldname: string; originalname: string; mimetype: string };
const appPath = (req: Request) => {
  const configured = process.env.EMPLOYEE_PORTAL_BASE_PATH || '';
  const path = configured || (req.userContext.appId ? '/app/' + req.userContext.appId : '');
  if (!/^\/app\/app_[a-z0-9]+$/.test(path)) throw new ServiceUnavailableException('手机入口地址尚未配置');
  return path;
};
const route = (req: Request) => req.path.replace(/^\/app\/app_[^/]+/, '');
const isCustomerPage = (path: string) =>
  /^\/delivery\/(?:construction-acceptance|m\/debugging-acceptance)\/[^/]+\/[^/]+$/.test(path);
const isCustomerApi = (path: string) =>
  /^\/api\/delivery-migrated\/(?:construction-customer|debugging\/customer)\/[^/]+\/[^/]+$/.test(path);
const fileName = (name: string) => {
  if ([...name].some(char => char.charCodeAt(0) > 255)) return name;
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('\uFFFD') ? name : decoded;
};

@Injectable()
export class PortalUploadGuard implements CanActivate {
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<Request>();
    if (!/^multipart\/form-data(?:;|$)/i.test(req.get('content-type') || '')) return true;
    const path = route(req);
    if (req.get('origin') !== process.env.EMPLOYEE_PORTAL_ORIGIN)
      throw new HttpException('请从艾服务手机入口操作', 403);
    if (path.startsWith('/api/employee-auth/')) throw new HttpException('登录请求格式无效', 400);
    const token = req.cookies?.[cookieName];
    if (typeof token !== 'string' || !token || token.length > 1024)
      throw new HttpException('请先完成手机验证码登录', 401);
    let response: globalThis.Response;
    try {
      response = await fetch(main + '/openapi/employee/auth/session', {
        headers: { Authorization: 'Bearer ' + upstreamKey('GET', '/openapi/employee/auth/session'), 'x-aiservice-employee-session': token },
        redirect: 'error', signal: AbortSignal.timeout(30000),
      });
    } catch { throw new ServiceUnavailableException('上传身份暂时无法确认，请重试'); }
    if (!response.ok && response.status !== 401)
      throw new ServiceUnavailableException('上传身份暂时无法确认，请重试');
    const envelope = await response.json().catch(() => null) as { data?: { authenticated?: boolean }; authenticated?: boolean } | null;
    if (!envelope) throw new ServiceUnavailableException('上传身份暂时无法确认，请重试');
    if (response.status === 401 || !(envelope.data ?? envelope).authenticated)
      throw new HttpException('登录已过期，请重新获取手机验证码', 401);
    return true;
  }
}

@Controller('api')
@UseGuards(PortalUploadGuard)
export class PortalApiController {
  @All('*')
  @UseInterceptors(AnyFilesInterceptor({ limits: { files: 3, fileSize: 100 * 1024 * 1024, fields: 100 } }))
  async proxy(@Req() req: Request, @Res() res: Response, @Body() body: Record<string, unknown>, @UploadedFiles() files: Upload[] = []) {
    res.setHeader('Cache-Control', 'private, no-store');
    const path = route(req);
    if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) ||
      !/^\/api\/(?:employee-auth|employee-files|delivery-migrated|service-center|work-orders|work-archive|responsibility-sync)(?:\/|$)/.test(path) ||
      /(?:\\|%2f|%5c|%2e|\.\.)/i.test(path)) throw new HttpException('页面接口不存在', 404);
    if (!['GET', 'HEAD'].includes(req.method)) {
      const expected = process.env.EMPLOYEE_PORTAL_ORIGIN;
      if (!expected || req.get('origin') !== expected) throw new HttpException('请从艾服务手机入口操作', 403);
    }
    const cookiePath = appPath(req);
    if (path === '/api/employee-auth/logout' && req.method === 'POST') {
      res.clearCookie(cookieName, { httpOnly: true, secure: true, sameSite: 'lax', path: cookiePath });
      return res.json({ authenticated: false });
    }
    const token = req.cookies?.[cookieName];
    if (!path.startsWith('/api/employee-auth/') && !isCustomerApi(path) &&
      (typeof token !== 'string' || !token || token.length > 1024))
      return res.status(401).json({ message: '请先完成手机验证码登录' });
    const suffix = path.startsWith('/api/employee-auth/') ? 'auth/' + path.slice('/api/employee-auth/'.length) : path.slice('/api/'.length);
    const target = new URL(main + '/openapi/employee/' + suffix);
    const key = upstreamKey(req.method, target.pathname.slice(new URL(main).pathname.length));
    const query = new URL(req.originalUrl, 'https://portal.invalid').search;
    target.search = query;
    const headers: Record<string, string> = { Authorization: 'Bearer ' + key, accept: 'application/json' };
    if (typeof token === 'string' && token.length <= 1024) {
      headers['x-aiservice-employee-session'] = token;
      headers.Cookie = cookieName + '=' + token;
    }
    let payload: string | FormData | undefined;
    if (!['GET', 'HEAD'].includes(req.method)) {
      if (files.length) {
        const form = new FormData();
        for (const [name, value] of Object.entries(body || {}))
          for (const item of Array.isArray(value) ? value : [value]) form.append(name, typeof item === 'string' ? item : JSON.stringify(item));
        for (const file of files) form.append(file.fieldname, new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), fileName(file.originalname));
        payload = form;
      } else { headers['content-type'] = 'application/json'; payload = JSON.stringify(body || {}); }
    }
    let upstream: globalThis.Response;
    try {
      upstream = await fetch(target, {
        method: req.method, headers, body: payload, redirect: 'error',
        signal: AbortSignal.timeout(files.length ? 120000 : 45000),
      });
    } catch { throw new ServiceUnavailableException('手机服务连接失败，请重试'); }
    const contentType = upstream.headers.get('content-type') || '';
    if (!contentType.includes('json')) {
      if (!upstream.ok || /html/i.test(contentType)) throw new ServiceUnavailableException('手机服务返回异常，请重试');
      res.status(upstream.status).setHeader('Content-Type', contentType || 'application/octet-stream');
      if (upstream.body) await pipeline(Readable.fromWeb(upstream.body as import('node:stream/web').ReadableStream<Uint8Array>), res);
      else res.end();
      return;
    }
    const envelope = await upstream.json() as { code?: number; data?: unknown; message?: string; msg?: string };
    const data = envelope && typeof envelope === 'object' && 'data' in envelope ? envelope.data : envelope;
    if (!upstream.ok) return res.status(upstream.status).json(data || envelope);
    if (typeof envelope.code === 'number' && ![0, 200].includes(envelope.code))
      return res.status(502).json({ message: envelope.message || envelope.msg || '手机服务暂时不可用，请重试' });
    if (path === '/api/employee-auth/login' && req.method === 'POST') {
      const login = data as { session?: string; profile?: { authenticated?: boolean } };
      if (!login?.profile?.authenticated || typeof login.session !== 'string' || login.session.length > 1024)
        throw new ServiceUnavailableException('登录会话未能建立，请重试');
      res.cookie(cookieName, login.session, { httpOnly: true, secure: true, sameSite: 'lax', path: cookiePath, maxAge: 8 * 3600000 });
      return res.json(login.profile);
    }
    return res.status(upstream.status).json(data);
  }
}

@Controller()
export class PortalViewController {
  @Get(['/', '*'])
  async render(@Req() req: Request, @Res() res: Response) {
    const path = route(req);
    if (/(?:Lark|Feishu)\//i.test(req.get('user-agent') || '') && !isCustomerPage(path)) {
      const query = new URL(req.originalUrl, 'https://portal.invalid').search;
      res.redirect(302, main + (path === '/' ? '/delivery/m/start' : path) + query);
      return;
    }
    if (path === '/') {
      const query = new URL(req.originalUrl, 'https://portal.invalid').search;
      res.redirect(302, appPath(req) + '/delivery/m/start' + query);
      return;
    }
    res.setHeader('Cache-Control', 'private, no-store');
    const basePath = appPath(req), ui = await currentUi(basePath);
    return res.render(ui.view, {
      appId: basePath.slice(5), basename: basePath, userId: '', userName: '', appName: '艾服务',
      __platform__: safeStringify({
        ...req.__platform_data__, userId: '', userType: 'employee_portal', employeePortal: true,
        basename: basePath, appId: basePath.slice(5), uiVersion: ui.version,
      }),
    });
  }
}

@Controller('employee-ui')
export class PortalAssetsController {
  @Get(':version/:name')
  async asset(@Param('version') version: string, @Param('name') name: string, @Req() req: Request, @Res() res: Response) {
    const result = await uiAsset(version, name, appPath(req));
    if (!result) throw new NotFoundException();
    res.setHeader('Content-Type', result.type);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.send(result.bytes);
  }
}
