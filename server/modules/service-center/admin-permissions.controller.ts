import { BadRequestException, Body, Controller, ForbiddenException, Get, Header, Param, Post, Query, Req } from '@nestjs/common';
import { AuthorizationSDK, NeedLogin, type UserSimpleDTO } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { configurableRoles } from '../../../shared/admin-access';
import { canManageAdminAccess } from './admin-access';

function requireManager(req: Request) {
  if (!canManageAdminAccess(req)) throw new ForbiddenException('只有艾服务后台管理员可以配置权限。');
}

function roleId(id: string) {
  if (!configurableRoles.some((item) => item.id === id)) throw new BadRequestException('角色不可在此配置。');
  return id;
}

function account(user: UserSimpleDTO) {
  const id = user.miaodaUserID ?? user.userID;
  const name = user.name?.zh_cn ?? user.name?.en_us;
  const department = user.department?.name?.zh_cn ?? user.department?.name?.en_us;
  return id && name ? { id, name, department } : undefined;
}

@Controller('api/service-center/permissions')
@NeedLogin()
export class AdminPermissionsController {
  constructor(private readonly platform: AuthorizationSDK) {}

  @Get('users')
  @Header('Cache-Control', 'private, no-store')
  async search(@Req() req: Request, @Query('query') query?: string) {
    requireManager(req);
    if (typeof query !== 'string' || !query.trim() || query.length > 80) throw new BadRequestException('请输入姓名或邮箱。');
    const response = await this.platform.search.search({
      query: query.trim(), includeExternalUser: false, pageSize: 20,
      filters: { userParam: { commonParam: { searchable: true, pageSize: 20 } } },
    });
    return (response.result.userResult?.items ?? []).map(account).filter(Boolean);
  }

  @Get(':role/members')
  @Header('Cache-Control', 'private, no-store')
  async members(@Req() req: Request, @Param('role') role: string, @Query('page') page?: string) {
    requireManager(req);
    if (page !== undefined && (typeof page !== 'string' || !/^\d{1,5}$/.test(page))) throw new BadRequestException('页码无效。');
    const result = await this.platform.members.list(roleId(role), { type: 'User', page: page ? Number(page) : 1, pageSize: 30 });
    return { users: (result.members.userList ?? []).map(account).filter(Boolean), hasMore: result.hasMore };
  }

  @Post(':role/members')
  async change(@Req() req: Request, @Param('role') role: string, @Body() body: { operation?: string; id?: string }) {
    requireManager(req);
    const id = roleId(role);
    if (typeof body?.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(body.id) ||
      (body.operation !== 'add' && body.operation !== 'remove')) throw new BadRequestException('请选择飞书账号。');
    const request = { members: { userList: [{ userID: body.id }] } };
    if (body.operation === 'add') await this.platform.members.add(id, request);
    else await this.platform.members.remove(id, request);
    return { ok: true };
  }
}
