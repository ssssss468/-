import { AuthNPaasService, AuthorizationSDK } from '@lark-apaas/fullstack-nestjs-core';
import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { StaffFeishuUser } from '../../../shared/api.interface';
import { callLarkJson } from '../../common/lark-openapi';
import { text } from './base-value';
import { BaseRepository } from './base.repository';

@Injectable()
export class StaffAccountsService {
  constructor(
    private readonly platform: AuthorizationSDK,
    private readonly authn: AuthNPaasService,
    private readonly base: BaseRepository,
  ) {}

  async search(query?: string): Promise<StaffFeishuUser[]> {
    if (typeof query !== 'string' || !query.trim() || query.length > 80)
      throw new BadRequestException('请输入飞书姓名或邮箱。');
    const response = await this.platform.search.search({
      query: query.trim(), includeExternalUser: false, pageSize: 20,
      filters: { userParam: { commonParam: { searchable: true, pageSize: 20 } } },
    });
    return (response.result.userResult?.items ?? []).flatMap((user) => {
      const id = user.miaodaUserID ?? user.userID;
      const name = user.name?.zh_cn || user.name?.en_us;
      const department = user.department?.name?.zh_cn || user.department?.name?.en_us;
      return id && /^\d{1,30}$/.test(id) && name ? [{ id, name, department }] : [];
    });
  }

  async resolve(userId?: string) {
    if (!userId || !/^\d{1,30}$/.test(userId))
      throw new BadRequestException('请先从飞书通讯录选择服务人员。');
    const feishuClientId = process.env.LARK_APP_ID;
    if (!feishuClientId) throw new ServiceUnavailableException('艾服务助手的飞书连接尚未配置。');

    // Open IDs belong to the app that sends the assignment card.
    const [openId] = await this.authn.getBatchOpenIds([userId], { feishuClientId });
    const userIdType = openId ? 'open_id' : 'union_id';
    const lookupId = openId ?? (await this.authn.getBatchUnionIds([userId], { feishuClientId }))[0];
    if (!lookupId) throw new BadRequestException('无法关联这个飞书账号，请核对组织成员状态后重试。');
    const result = await callLarkJson(
      { operation: 'contact.user.get' },
      (client) => client.contact.user.get({
        path: { user_id: lookupId },
        params: { user_id_type: userIdType },
      }),
    );
    const user = result.data?.user;
    const appOpenId = user?.open_id;
    const status = user?.status;
    if (!user?.name || !appOpenId?.startsWith('ou_') ||
        status?.is_resigned || status?.is_frozen || status?.is_exited || status?.is_activated === false)
      throw new BadRequestException('这个飞书账号当前无法派单，请选择可用的组织成员。');

    const duplicate = (await this.base.search('staff', ['姓名'], {
      conjunction: 'or',
      conditions: [
        { field_name: '妙搭用户ID', operator: 'is', value: [userId] },
        { field_name: '飞书OpenID', operator: 'is', value: [appOpenId] },
      ],
    }, undefined, 1)).items?.[0];
    if (duplicate)
      throw new ConflictException('该飞书账号已绑定服务人员「' + text(duplicate.fields['姓名']) + '」，请编辑已有档案。');

    // A stable create token also covers concurrent submissions before either search sees the new row.
    const hash = createHash('sha256').update('aiservice-staff:' + appOpenId).digest('hex');
    const requestId = hash.slice(0, 8) + '-' + hash.slice(8, 12) + '-4' + hash.slice(13, 16) +
      '-8' + hash.slice(17, 20) + '-' + hash.slice(20, 32);
    return { userId, openId: appOpenId, name: user.name, requestId };
  }
}
