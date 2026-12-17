import { BadRequestException, HttpException, Inject, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { DeliveryDirectoryService } from '../delivery/directory.service';
import { staff } from '../delivery/legacy/database/schema';
import { CustomerSms } from '../work-orders/customer-sms';
import { issueEmployeeSession, normalizeEmployeePhone, phoneHash, readEmployeeSession } from './employee-session';
import { employeeSubject } from './employee-actor';
import { employeeCredentialSql } from './employee-sql-context';

export const EMPLOYEE_COOKIE = 'aiservice_employee';
export const employeeLoginEnabled = () => process.env.AISERVICE_EMPLOYEE_LOGIN_ENABLED === 'true';

@Injectable()
export class EmployeeAuthService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly directory: DeliveryDirectoryService,
    private readonly sms: CustomerSms,
  ) {}

  private secret() {
    const secret = process.env.AISERVICE_CUSTOMER_SESSION_SECRET;
    if (!employeeLoginEnabled() || !secret || secret.length < 32)
      throw new ServiceUnavailableException('员工手机号登录尚未开通');
    return secret;
  }

  mutationOrigin(req: Request) {
    const origin = process.env.AISERVICE_EMPLOYEE_ORIGIN || 'https://m9odojouw5.feishuapp.com';
    if (req.get('origin') !== origin) throw new BadRequestException('请从艾服务手机页面发起操作');
  }

  async send(value: unknown) {
    this.secret();
    const phone = normalizeEmployeePhone(value);
    if (!phone) throw new BadRequestException('请输入有效的11位手机号');
    await employeeCredentialSql(async () => {
      const person = await this.directory.loginStaff(phone);
      if (person && !await this.sms.send(phone, 'employee')) throw new HttpException('发送过于频繁，请稍后再试', 429);
    });
    return { retryAfterSeconds: 60, message: '如该手机号已开通员工账号，验证码将发送至手机' };
  }

  async authenticate(value: unknown, code: unknown) {
    const secret = this.secret();
    const phone = normalizeEmployeePhone(value);
    if (!phone || typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new BadRequestException('请输入有效手机号和6位验证码');
    const person = await employeeCredentialSql(async () => {
      const found = await this.directory.loginStaff(phone);
      if (!found || !await this.sms.verify(phone, code, 'employee'))
        throw new UnauthorizedException('手机号或验证码有误，或账号尚未开通');
      return found;
    });
    const session = issueEmployeeSession({
      staffId: person.id, userId: person.platformUserId || employeeSubject(person.id), phoneHash: phoneHash(phone, secret),
      expiresAt: Date.now() + 8 * 3600000,
    }, secret);
    return { session, profile: { authenticated: true, mode: 'sms', staffName: person.name } };
  }

  async login(value: unknown, code: unknown, res: Response) {
    const { session, profile } = await this.authenticate(value, code);
    res.cookie(EMPLOYEE_COOKIE, session, {
      httpOnly: true, secure: true, sameSite: 'lax',
      path: process.env.CLIENT_BASE_PATH || '/app/app_17jva2s4uvj', maxAge: 8 * 3600000,
    });
    return profile;
  }

  async fromRequest(req: Request) {
    const bridgeToken = req.path?.replace(/^\/app\/app_[^/]+/, '').startsWith('/openapi/employee/')
      ? req.get('x-aiservice-employee-session') : undefined;
    const cookie: unknown = bridgeToken || req.cookies?.[EMPLOYEE_COOKIE];
    if (!cookie) return null;
    const secret = this.secret();
    const session = readEmployeeSession(cookie, secret);
    if (!session) throw new UnauthorizedException('登录已过期，请重新获取手机验证码');
    return employeeCredentialSql(async () => {
      const [person] = await this.db.select().from(staff).where(
        and(eq(staff.id, session.staffId), eq(staff.status, 'active')),
      ).limit(1);
      const phone = normalizeEmployeePhone(person?.phone);
      if (!phone || (person.platformUserId || employeeSubject(person.id)) !== session.userId || phoneHash(phone, secret) !== session.phoneHash)
        throw new UnauthorizedException('人员资料已变更，请重新登录');
      const current = await this.directory.loginStaff(phone);
      if (!current || current.id !== person.id || (current.platformUserId || employeeSubject(current.id)) !== session.userId)
        throw new UnauthorizedException('人员资料已变更，请重新登录');
      return current;
    });
  }

  logout(res: Response) {
    res.clearCookie(EMPLOYEE_COOKIE, {
      httpOnly: true, secure: true, sameSite: 'lax',
      path: process.env.CLIENT_BASE_PATH || '/app/app_17jva2s4uvj',
    });
  }
}
