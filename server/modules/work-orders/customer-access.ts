import {
  BadGatewayException, BadRequestException, ForbiddenException, Injectable,
  ServiceUnavailableException, UnauthorizedException,
} from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { configuredPilotProject, demoMode, onlineWorkPilot, pilotProject, productionWork, type CustomerIdentity } from './work-order.model';
import { WorkDirectory } from './work-directory';
import { CustomerSms } from './customer-sms';
import { CustomerProjectContacts } from './customer-project-contacts';
import { WorkStore } from './work-store';

const cookieName = 'aiservice_customer';
const sessionHours = 8;
const demoKey = randomBytes(32);
const phonePattern = /^1[3-9]\d{9}$/;

function key() {
  if (demoMode()) return demoKey;
  const value = process.env.AISERVICE_CUSTOMER_SESSION_SECRET;
  if (!value || value.length < 32) throw new ServiceUnavailableException('客户登录尚未开通。');
  return value;
}

function signature(data: string) { return createHmac('sha256', key()).update(data).digest(); }

@Injectable()
export class CustomerAccess {
  constructor(private readonly directory: WorkDirectory, private readonly customerSms: CustomerSms,
    private readonly store: WorkStore, private readonly projectContacts: CustomerProjectContacts) {}

  private async hasOtherAccess(customer: CustomerIdentity) {
    if (!productionWork() || customer.projectScope || demoMode()) return false;
    const orders = await this.store.list('客户ID', customer.id, 1);
    if (orders.some((order) => order.customerId === customer.id)) return true;
    return (await this.projectContacts.projects(customer)).length > 0;
  }

  mutationOrigin(req: Request) {
    if (onlineWorkPilot()) throw new ForbiddenException('客户 H5 未加入本次员工试点。');
    const allowed = demoMode() ? [req.get('host')].filter(Boolean).flatMap((host) => ['http://' + host]) :
      [process.env.AISERVICE_CUSTOMER_ORIGIN].filter(Boolean);
    const origin = req.get('origin');
    if (!origin || !allowed.includes(origin)) throw new ForbiddenException('请从艾服务客户页面发起操作。');
  }

  private phone(value: unknown) {
    if (typeof value !== 'string' || !phonePattern.test(value)) throw new BadRequestException('请输入已登记的 11 位手机号。');
    return value;
  }

  private async sms(path: 'send' | 'verify', phone: string, code?: string) {
    const base = process.env.AISERVICE_SMS_PROVIDER_URL;
    const token = process.env.AISERVICE_SMS_PROVIDER_TOKEN;
    if (!base?.startsWith('https://') || !token) throw new ServiceUnavailableException('短信服务尚未开通。');
    let response: Awaited<ReturnType<typeof fetch>>;
    try {
      response = await fetch(base.replace(/\/+$/, '') + '/' + path, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, code }),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
    } catch { throw new BadGatewayException('短信服务暂不可用，请稍后重试。'); }
    if ([400, 401, 403, 429].includes(response.status)) return false;
    if (!response.ok) throw new BadGatewayException('短信服务暂不可用，请稍后重试。');
    const result: unknown = await response.json().catch(() => null);
    return typeof result === 'object' && result !== null && 'ok' in result && result.ok === true;
  }

  private verifyCode(phone: string, code: string, audience: 'customer' | 'bridge') {
    return process.env.AISERVICE_SMS_PROVIDER === 'aliyun'
      ? this.customerSms.verify(phone, code, audience) : this.sms('verify', phone, code);
  }

  private async eligible(phone: string, audience: 'customer' | 'bridge', signedId?: string, reportProject?: string) {
    const testPhones = process.env.AISERVICE_CUSTOMER_SMS_TEST_PHONES?.split(',').map((value) => value.trim());
    const projectScope = !productionWork() && audience === 'bridge' && testPhones?.includes(phone) ? configuredPilotProject() : undefined;
    const formal = productionWork() && !projectScope;
    if (signedId && audience === 'bridge' && !demoMode()) {
      const identity: CustomerIdentity = { id: signedId, phone, name: '', projectScope, excludeDemoProjects: formal };
      const [current, access] = await Promise.all([
        this.directory.customer(phone, formal),
        reportProject ? this.directory.verifyReportTarget(identity, reportProject) : this.directory.projects(identity),
      ]);
      if (!current || current.id !== signedId) return undefined;
      // Preserve session and retry behavior for unavailable targets.
      const allowed = typeof access === 'boolean' ? access || (await this.directory.projects(identity)).length > 0 : access.length > 0;
      if (!allowed && !await this.hasOtherAccess(identity)) return undefined;
      return Object.assign(identity, current);
    }
    const customer = await this.directory.customer(phone, formal);
    if (!customer) return undefined;
    const identity = projectScope ? { ...customer, projectScope } : customer;
    if (audience === 'bridge' && !(await this.directory.projects(identity)).length && !await this.hasOtherAccess(identity)) return undefined;
    return identity;
  }

  async send(value: unknown, audience: 'customer' | 'bridge' = 'customer') {
    const phone = this.phone(value);
    if (!demoMode() && await this.eligible(phone, audience)) {
      if (process.env.AISERVICE_SMS_PROVIDER === 'aliyun') await this.customerSms.send(phone, audience);
      else if (!await this.sms('send', phone)) throw new BadRequestException('验证码暂时无法发送，请稍后重试。');
    }
    return { retryAfterSeconds: 60 };
  }

  async verify(value: unknown, code: unknown, audience: 'customer' | 'bridge' = 'customer') {
    const { session, profile } = await this.verifyCustomer(value, code, audience);
    return { session, profile };
  }

  async verifyCustomer(value: unknown, code: unknown, audience: 'customer' | 'bridge') {
    const phone = this.phone(value);
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new BadRequestException('请输入六位验证码。');
    const customer = await this.eligible(phone, audience);
    if (!customer || !(demoMode() && audience === 'customer' ? code === '123456' : await this.verifyCode(phone, code, audience)))
      throw new BadRequestException('手机号或验证码有误。');
    const maxAge = sessionHours * 3600000;
    const data = Buffer.from(JSON.stringify({ id: customer.id, phone, aud: audience, expiry: Date.now() + maxAge })).toString('base64url');
    return { session: data + '.' + signature(data).toString('base64url'), profile: this.profile(customer), customer };
  }

  async login(value: unknown, code: unknown, res: Response) {
    const verified = await this.verify(value, code);
    res.cookie(cookieName, verified.session, {
      httpOnly: true, secure: !demoMode(), sameSite: 'strict', path: '/', maxAge: sessionHours * 3600000,
    });
    return verified.profile;
  }

  async customer(req: Request): Promise<CustomerIdentity> {
    if (onlineWorkPilot()) throw new UnauthorizedException('客户 H5 未加入本次员工试点。');
    return this.fromSession(req.cookies?.[cookieName]);
  }

  async fromSession(cookie: unknown, audience: 'customer' | 'bridge' = 'customer', reportProject?: string): Promise<CustomerIdentity> {
    if (typeof cookie !== 'string' || cookie.length > 512) throw new UnauthorizedException('请先登录。');
    const [data, mac, ...trailing] = cookie.split('.');
    if (!data || !mac || trailing.length) throw new UnauthorizedException('请重新登录。');
    const provided = Buffer.from(mac, 'base64url');
    const expected = signature(data);
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected))
      throw new UnauthorizedException('请重新登录。');
    const saved = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as { id: string; phone: string; expiry: number; aud?: string };
    if ((saved.aud ?? 'customer') !== audience || !Number.isFinite(saved.expiry) || saved.expiry <= Date.now())
      throw new UnauthorizedException('登录已过期，请重新登录。');
    const customer = await this.eligible(saved.phone, audience, saved.id, reportProject);
    if (customer?.id !== saved.id) throw new UnauthorizedException('当前联系人信息已变更，请重新登录。');
    return customer;
  }

  logout(res: Response) {
    res.clearCookie(cookieName, { httpOnly: true, secure: !demoMode(), sameSite: 'strict', path: '/' });
  }

  profile(customer: CustomerIdentity) {
    return {
      maskedPhone: customer.phone.slice(0, 3) + '****' + customer.phone.slice(-4),
      phone: customer.phone, contactName: customer.name,
      workEnvironment: demoMode() ? 'demo' : customer.projectScope || pilotProject() ? 'pilot' : undefined,
    };
  }
}
