import {
  BadRequestException,
  HttpException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { CustomerSms } from '../../../../work-orders/customer-sms';
import { normalizeEmployeePhone } from '../../../../employee-auth/employee-session';

const AUDIENCE = 'customer-evaluation';
const SESSION_HOURS = 8;
const PHONE_PATTERN = /^1[3-9]\d{9}$/;

export interface CustomerEvaluationLoginInput {
  phone?: unknown;
  code?: unknown;
  kind?: unknown;
  id?: unknown;
  token?: unknown;
}

@Injectable()
export class CustomerEvaluationAuthService {
  constructor(private readonly sms: CustomerSms) {}

  private secret() {
    const secret = process.env.AISERVICE_CUSTOMER_SESSION_SECRET;
    if (!secret || secret.length < 32)
      throw new ServiceUnavailableException('手机验证码登录尚未开通');
    return secret;
  }

  private scope(kind: string, id: string, ticketToken: string) {
    return createHash('sha256').update(`${kind}:${id}:${ticketToken}`).digest('base64url');
  }

  private signature(value: string) {
    return createHmac('sha256', this.secret()).update(`${AUDIENCE}:${value}`).digest();
  }

  async sendCode(value: unknown) {
    const phone = normalizeEmployeePhone(value);
    if (!phone) throw new BadRequestException('请输入有效的11位手机号');
    const sent = await this.sms.send(phone, AUDIENCE);
    if (!sent) throw new HttpException('该手机号60秒内只能发送一次验证码，请稍后再试', 429);
    return { retryAfterSeconds: 60, message: '验证码已发送，请查收短信' };
  }

  async login(body: CustomerEvaluationLoginInput) {
    const phone = normalizeEmployeePhone(body.phone);
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (!phone || !/^\d{6}$/.test(code))
      throw new BadRequestException('请输入有效手机号和6位验证码');
    const kind = body.kind === 'construction' || body.kind === 'debugging' ? body.kind : null;
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const ticketToken = typeof body.token === 'string' ? body.token.trim() : '';
    if (!kind || !id || !ticketToken) throw new BadRequestException('评价链接无效');
    if (!await this.sms.verify(phone, code, AUDIENCE))
      throw new UnauthorizedException('手机号或验证码有误，请重新输入');
    const expiresAt = Date.now() + SESSION_HOURS * 3600000;
    const payload = Buffer.from(JSON.stringify({
      aud: AUDIENCE,
      phone,
      scope: this.scope(kind, id, ticketToken),
      exp: expiresAt,
    })).toString('base64url');
    return {
      token: payload + '.' + this.signature(payload).toString('base64url'),
      phone,
      expiresAt,
    };
  }

  verify(auth: unknown, kind: 'construction' | 'debugging', id: string, ticketToken: string): string {
    if (typeof auth !== 'string' || auth.length > 1024)
      throw new UnauthorizedException('请先完成手机号验证码登录');
    const [payload, signature, extra] = auth.split('.');
    if (!payload || !signature || extra !== undefined || !/^[\w-]+$/.test(payload) || !/^[\w-]+$/.test(signature))
      throw new UnauthorizedException('请先完成手机号验证码登录');
    const expected = this.signature(payload);
    const provided = Buffer.from(signature, 'base64url');
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected))
      throw new UnauthorizedException('登录已失效，请重新验证手机号');
    try {
      const saved = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        aud?: unknown;
        phone?: unknown;
        scope?: unknown;
        exp?: unknown;
      };
      if (
        saved.aud !== AUDIENCE ||
        typeof saved.phone !== 'string' ||
        !PHONE_PATTERN.test(saved.phone) ||
        typeof saved.scope !== 'string' ||
        !Number.isFinite(saved.exp) ||
        Number(saved.exp) <= Date.now() ||
        saved.scope !== this.scope(kind, id, ticketToken)
      )
        throw new UnauthorizedException('登录已失效，请重新验证手机号');
      return saved.phone;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('登录已失效，请重新验证手机号');
    }
  }
}
