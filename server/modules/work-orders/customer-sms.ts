import { BadGatewayException, Inject, Injectable, Logger, Optional, ServiceUnavailableException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { SendSmsRequest, default as SmsClient } from '@alicloud/dysmsapi20170525';
import { $OpenApiUtil } from '@alicloud/openapi-core';
import { sql } from 'drizzle-orm';
import { createHmac, randomInt } from 'node:crypto';
import { employeeSmsGateway, sendEmployeeSms } from './employee-sms-gateway';

@Injectable()
export class CustomerSms {
  private readonly logger = new Logger(CustomerSms.name);

  constructor(@Optional() @Inject(DRIZZLE_DATABASE) private readonly db?: PostgresJsDatabase) {}

  private database() {
    if (!this.db) throw new ServiceUnavailableException('短信验证码服务尚未开通。');
    return this.db;
  }

  private digest(value: string) {
    const secret = process.env.AISERVICE_CUSTOMER_SESSION_SECRET;
    if (!secret || secret.length < 32) throw new ServiceUnavailableException('短信验证码服务尚未开通。');
    return createHmac('sha256', secret).update('aiservice:sms:' + value).digest('hex');
  }

  async send(phone: string, audience: string) {
    const employee = audience === 'employee';
    const accessKeyId = process.env.AISERVICE_SMS_ACCESS_KEY_ID;
    const accessKeySecret = process.env.AISERVICE_SMS_ACCESS_KEY_SECRET;
    const signName = process.env.AISERVICE_SMS_SIGN;
    const templateCode = process.env.AISERVICE_SMS_TEMPLATE;
    const aliyunConfigured = Boolean(accessKeyId && accessKeySecret && signName && templateCode);
    // Employee login uses the supplied zby-04 adapter only as a fallback. When
    // the direct Aliyun credentials are configured, use the same approved
    // signature/template as the customer SMS flow so production can send
    // without depending on the private adapter network.
    const gateway = employee && !aliyunConfigured ? employeeSmsGateway() : null;
    if (!aliyunConfigured && !gateway)
      throw new ServiceUnavailableException('短信验证码服务尚未开通。');

    const db = this.database();
    const phoneKey = this.digest('phone:' + phone);
    const code = String(randomInt(employee ? 10000 : 1000000)).padStart(employee ? 4 : 6, '0');
    const digest = this.digest(`${audience}:${phone}:${code}`);
    const rows = await db.execute(sql`
      INSERT INTO aiservice_customer_sms (phone_key, digest, sent_at, bucket_start, send_count, attempts, active)
      VALUES (${phoneKey}, ${digest}, now(), now(), 1, 0, false)
      ON CONFLICT (phone_key) DO UPDATE SET
        digest = excluded.digest, sent_at = now(), attempts = 0, active = false,
        bucket_start = CASE WHEN aiservice_customer_sms.bucket_start <= now() - interval '1 hour'
          THEN now() ELSE aiservice_customer_sms.bucket_start END,
        send_count = CASE WHEN aiservice_customer_sms.bucket_start <= now() - interval '1 hour'
          THEN 1 ELSE aiservice_customer_sms.send_count + 1 END
      WHERE aiservice_customer_sms.sent_at <= now() - interval '1 minute'
        AND (aiservice_customer_sms.bucket_start <= now() - interval '1 hour' OR aiservice_customer_sms.send_count < 5)
      RETURNING phone_key
    `);
    if (!rows.length) return false;

    try {
      if (gateway) {
        await sendEmployeeSms(phone, code, gateway);
      } else {
        const client = new SmsClient(new $OpenApiUtil.Config({ accessKeyId, accessKeySecret, endpoint: 'dysmsapi.aliyuncs.com',
          connectTimeout: 3000, readTimeout: 8000 }));
        const result = await client.sendSms(new SendSmsRequest({ phoneNumbers: phone, signName, templateCode,
          templateParam: JSON.stringify({ name: code }) }));
        if (result.body?.code !== 'OK') {
          this.logger.warn(`SMS send rejected (${result.body?.code ?? 'unknown'})`);
          throw new Error('SMS rejected');
        }
      }
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
        && /^[\w.-]{1,80}$/.test(error.code)) this.logger.warn(`SMS send failed (${error.code})`);
      throw new BadGatewayException('短信发送暂不可用，请稍后重试。');
    }

    await db.execute(sql`UPDATE aiservice_customer_sms SET active = true WHERE phone_key = ${phoneKey} AND digest = ${digest}`);
    return true;
  }

  async verify(phone: string, code: string, audience: string) {
    const employee = audience === 'employee';
    if (!(employee ? /^\d{4}$/ : /^\d{6}$/).test(code)) return false;
    const validity = employee ? sql`interval '10 minutes'` : sql`interval '5 minutes'`;
    const phoneKey = this.digest('phone:' + phone);
    const digest = this.digest(`${audience}:${phone}:${code}`);
    const rows = await this.database().execute<{ accepted: boolean }>(sql`
      UPDATE aiservice_customer_sms SET attempts = attempts + 1, active = digest <> ${digest}
      WHERE phone_key = ${phoneKey} AND active AND attempts < 5 AND sent_at > now() - ${validity}
      RETURNING NOT active AS accepted
    `);
    return rows[0]?.accepted === true;
  }
}
