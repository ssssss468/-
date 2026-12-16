import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { employeeEntryCard } from '../employee-auth/employee-entry-links';
interface BotResult {
  code: number;
  expire?: number;
  tenant_access_token?: string;
  data?: {
    message_id?: string;
    items?: { member_id?: string }[];
    has_more?: boolean;
    page_token?: string;
  };
}
@Injectable()
export class DeliveryBotService {
  private tokenCache?: { value: string; expires: number; appId: string };
  private async json(
    path: string,
    body: unknown,
    token?: string,
    method = 'POST',
  ): Promise<BotResult> {
    let response: Response;
    try {
      response = await fetch('https://open.feishu.cn/open-apis/' + path, {
        method,
        headers: {
          'content-type': 'application/json',
          ...(token ? { authorization: 'Bearer ' + token } : {}),
        },
        ...(method === 'GET' ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(20000),
      });
    } catch {
      throw new ServiceUnavailableException('飞书机器人连接失败，请重试');
    }
    const result = (await response.json()) as BotResult;
    if (!response.ok || result.code !== 0) {
      if (response.status === 401) this.tokenCache = undefined;
      throw new ServiceUnavailableException('飞书机器人请求失败（错误码 ' + result.code + '）');
    }
    return result;
  }
  private async token() {
    const appId = process.env.DELIVERY_BOT_APP_ID || process.env.LARK_APP_ID,
      secret =
        process.env.DELIVERY_BOT_APP_SECRET ||
        (!process.env.DELIVERY_BOT_APP_ID ? process.env.LARK_APP_SECRET : undefined);
    if (!appId || !secret) throw new ServiceUnavailableException('交付机器人尚未完成绑定');
    if (
      !this.tokenCache ||
      this.tokenCache.appId !== appId ||
      this.tokenCache.expires < Date.now()
    ) {
      const t = await this.json('auth/v3/tenant_access_token/internal', {
        app_id: appId,
        app_secret: secret,
      });
      if (!t.tenant_access_token) throw new ServiceUnavailableException('机器人身份校验失败');
      this.tokenCache = {
        value: t.tenant_access_token,
        expires: Date.now() + Math.max(0, (t.expire ?? 0) - 60) * 1000,
        appId,
      };
    }
    return this.tokenCache.value;
  }
  async associationCard(
    receiver: string,
    card: unknown,
    uuid: string,
    type: 'email' | 'chat_id' | 'user_id' = 'email',
  ) {
    const r = await this.json(
      'im/v1/messages?receive_id_type=' + type,
      { receive_id: receiver, msg_type: 'interactive', content: JSON.stringify(employeeEntryCard(card)), uuid },
      await this.token(),
    );
    if (!r.data?.message_id) throw new ServiceUnavailableException('飞书未返回消息编号');
    return r.data;
  }
  async groupMember(chatId: string, userId: string) {
    let cursor = '';
    for (let page = 0; page < 100; page++) {
      const r = await this.json(
        'im/v1/chats/' +
          encodeURIComponent(chatId) +
          '/members?member_id_type=user_id&page_size=100' +
          (cursor ? '&page_token=' + encodeURIComponent(cursor) : ''),
        undefined,
        await this.token(),
        'GET',
      );
      if (r.data?.items?.some((item) => item.member_id === userId)) return true;
      if (!r.data || !Array.isArray(r.data.items))
        throw new ServiceUnavailableException('群成员校验返回异常');
      if (!r.data.has_more) return false;
      if (!r.data.page_token || r.data.page_token === cursor)
        throw new ServiceUnavailableException('群成员分页校验失败');
      cursor = r.data.page_token;
    }
    throw new ServiceUnavailableException('群成员校验范围过大，请联系管理员');
  }
  async updateCard(messageId: string, card: unknown) {
    await this.json(
      'im/v1/messages/' + encodeURIComponent(messageId),
      { content: JSON.stringify(employeeEntryCard(card)) },
      await this.token(),
      'PATCH',
    );
  }
}
