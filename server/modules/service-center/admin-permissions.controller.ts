import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Header, Param, Post, Query, Req } from '@nestjs/common';
import { AuthNPaasService, AuthorizationSDK, NeedLogin, type UserSimpleDTO } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { randomUUID } from 'node:crypto';
import {
  administratorRole,
  adminSections,
  customRoleId,
  customRolePermissions,
  deliveryRoleId,
  deliveryRoleKey,
  deliveryBuiltinRoles,
  deliveryPermissionsForRole,
  editableAdminSections,
  isDeliveryBuiltinRole,
  type AdminSection,
  type AdminUserAssignment,
  type ConfigurableRole,
  type PermissionAuditRoleRef,
} from '../../../shared/admin-access';
import { DELIVERY_PERMISSIONS } from '@shared/delivery-source/permissions';
import { canManageAdminAccess } from './admin-access';
import { permissionChanges } from './permission-audit';
import { PermissionAuditService } from './permission-audit.service';

function requireManager(req: Request) {
  if (!canManageAdminAccess(req)) throw new ForbiddenException('只有艾服务后台管理员可以配置权限。');
}

function roleId(id: string) {
  if (!isDeliveryBuiltinRole(id) && !customRolePermissions(id)) throw new BadRequestException('角色不可在此配置。');
  return id;
}

function displayName(name: UserSimpleDTO['name'] | string) {
  return typeof name === 'string' ? name.trim() : name?.zh_cn?.trim() || name?.en_us?.trim();
}

function account(user: UserSimpleDTO) {
  const id = user.miaodaUserID?.trim() || user.userID?.trim();
  const name = displayName(user.name) || user.email?.trim();
  const department = user.department?.name?.zh_cn || user.department?.name?.en_us;
  if (id) return { id, name: name || id, department };
  return undefined;
}

function actorOf(req: Request) {
  const user = req.userContext;
  const id = user.userId?.trim() || '';
  const name = user.userName?.trim() || user.userNameI18n?.zh_cn?.trim() ||
    user.userNameEn?.trim() || id;
  return { id, name: name || id };
}

function auditRoleRefs(catalog: ConfigurableRole[], roleIds: string[]): PermissionAuditRoleRef[] {
  return roleIds.map((roleId) => ({
    id: roleId,
    label: catalog.find((role) => role.id === roleId)?.label ?? roleId,
  }));
}

@Controller(['api/service-center/permissions', 'openapi/employee/service-center/permissions'])
@NeedLogin()
export class AdminPermissionsController {
  constructor(
    private readonly platform: AuthorizationSDK,
    private readonly directory: AuthNPaasService,
    private readonly audit: PermissionAuditService,
  ) {}

  private async ensureDeliveryRoles() {
    const existing = await this.platform.roles.list();
    const existingIds = new Set(existing.map((role) => role.bizID).filter(Boolean));
    for (const role of deliveryBuiltinRoles) {
      const hasRole = existingIds.has(role.id) ||
        (role.id !== administratorRole && existing.some((entry) =>
          entry.bizID && deliveryRoleKey(entry.bizID) ===
          (role.id === 'aiservice_delivery_construction_group'
            ? 'construction'
            : role.id === 'aiservice_delivery_debugging_supervisor'
              ? 'debugging-supervisor'
              : 'debugging-staff')));
      if (role.id !== administratorRole && !hasRole) {
        await this.platform.roles.create({ role: { name: role.label, bizID: role.id } });
      }
    }
  }

  private async roleCatalog(): Promise<ConfigurableRole[]> {
    await this.ensureDeliveryRoles();
    const entries = await this.platform.roles.list();
    return [
      {
        id: administratorRole,
        label: '管理员',
        read: [...adminSections],
        write: [...editableAdminSections],
        deliveryPermissions: [...deliveryPermissionsForRole(administratorRole)],
      },
      ...entries.flatMap(({ bizID, name }) => {
        if (!bizID || bizID === administratorRole) return [];
        const allowed = customRolePermissions(bizID);
        const deliveryRole = isDeliveryBuiltinRole(bizID);
        return name && (allowed || deliveryRole)
          ? [{
            id: bizID,
            label: name,
            read: [...(allowed?.read ?? adminSections)],
            write: [...(allowed?.write ?? editableAdminSections)],
            deliveryPermissions: [...deliveryPermissionsForRole(bizID)],
          }]
          : [];
      }),
    ];
  }

  private async memberNames(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    const openIds = ids.filter((id) => id.startsWith('ou_'));
    const openIdMap = new Map<string, string>();
    for (let offset = 0; offset < openIds.length; offset += 200) {
      const batch = openIds.slice(offset, offset + 200);
      const mapped = await this.directory.getBatchMiaodaUserIdsByOpenIds(batch).catch(() => []);
      batch.forEach((id, index) => {
        const userId = mapped[index];
        if (userId) openIdMap.set(id, userId);
      });
    }
    const pairs = ids.flatMap((id) => {
      const userId = id.startsWith('ou_') ? openIdMap.get(id) : id;
      return userId ? [{ id, userId }] : [];
    });
    if (!pairs.length) return new Map();
    const names = new Map<string, string>();
    for (let offset = 0; offset < pairs.length; offset += 200) {
      const batch = pairs.slice(offset, offset + 200);
      const profiles = await this.directory.listUsersByIds(batch.map(({ userId }) => userId)).catch(() => []);
      batch.forEach(({ id }, index) => {
        const name = displayName(profiles[index]?.name);
        if (name) names.set(id, name);
      });
    }
    return names;
  }

  private async roleMembers(roleId: string): Promise<{ members: UserSimpleDTO[]; incomplete: boolean }> {
    const members: UserSimpleDTO[] = [];
    let page = 1;
    for (;;) {
      const result = await this.platform.members.list(roleId, { type: 'User', page, pageSize: 500 });
      const batch = result.members.userList ?? [];
      members.push(...batch);
      if (!result.hasMore || !batch.length) return { members, incomplete: result.hasMore && !batch.length };
      page += 1;
      if (page > 20) return { members, incomplete: true };
    }
  }

  private async userAssignments(): Promise<{
    catalog: ConfigurableRole[];
    users: AdminUserAssignment[];
    incomplete: boolean;
  }> {
    const catalog = await this.roleCatalog();
    const roleMembers = await Promise.all(catalog.map(async (role) => ({
      role,
      ...(await this.roleMembers(role.id)),
    })));
    const users = new Map<string, AdminUserAssignment>();
    for (const { role, members } of roleMembers) {
      for (const member of members) {
        const accountInfo = account(member);
        if (!accountInfo) continue;
        const current = users.get(accountInfo.id);
        if (current) {
          if (!current.roleIds.includes(role.id)) current.roleIds.push(role.id);
          if (current.name === current.id && accountInfo.name !== accountInfo.id) current.name = accountInfo.name;
          if (!current.department && accountInfo.department) current.department = accountInfo.department;
        } else {
          users.set(accountInfo.id, { ...accountInfo, roleIds: [role.id] });
        }
      }
    }
    const unnamed = [...users.values()].filter((user) => user.name === user.id).map((user) => user.id);
    if (unnamed.length) {
      const names = await this.memberNames(unnamed);
      for (const user of users.values()) {
        if (user.name === user.id) user.name = names.get(user.id) ?? user.name;
      }
    }
    const sorted = [...users.values()].sort((a, b) =>
      a.name.localeCompare(b.name, 'zh-Hans-CN') || a.id.localeCompare(b.id));
    return { catalog, users: sorted, incomplete: roleMembers.some((entry) => entry.incomplete) };
  }

  @Get('roles')
  @Header('Cache-Control', 'private, no-store')
  async roles(@Req() req: Request) {
    requireManager(req);
    return this.roleCatalog();
  }

  @Post('roles')
  async create(@Req() req: Request, @Body() body: { name?: string; read?: AdminSection[]; write?: AdminSection[]; deliveryPermissions?: string[] }) {
    requireManager(req);
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const deliveryPermissions = Array.isArray(body.deliveryPermissions)
      ? [...new Set(body.deliveryPermissions.filter((code) => DELIVERY_PERMISSIONS.some((item) => item.code === code)))]
      : [];
    if (!name || name.length > 40 || ['管理员', '艾服务后台管理员'].includes(name) ||
      !Array.isArray(body.read) || !Array.isArray(body.write) ||
      body.read.some((section) => !adminSections.includes(section)) ||
      body.write.some((section) => !editableAdminSections.includes(section)) ||
      !body.read.length && !body.write.length && !deliveryPermissions.length) throw new BadRequestException('请填写角色名称和至少一项权限。');
    const roles = await this.platform.roles.list();
    if (roles.some((role) => role.name === name)) throw new BadRequestException('已有同名角色。');
    const permissions = { read: [...new Set([...body.read, ...body.write])], write: [...new Set(body.write)] };
    const id = customRoleId(permissions, randomUUID().replace(/-/g, '').slice(0, 16), deliveryPermissions);
    await this.platform.roles.create({ role: { name, bizID: id } });
    const actor = actorOf(req);
    await this.audit.log({
      action: 'role_create',
      actorId: actor.id,
      actorName: actor.name,
      roleId: id,
      roleName: name,
      summary: '新建角色「' + name + '」并配置权限',
      detail: {
        changedPermissions: permissionChanges(
          { read: [], write: [], deliveryPermissions: [] },
          { read: permissions.read, write: permissions.write, deliveryPermissions },
        ),
      },
    });
    return { id, label: name, ...permissions, deliveryPermissions };
  }

  @Post('roles/:role')
  async update(
    @Req() req: Request,
    @Param('role') role: string,
    @Body() body: { read?: AdminSection[]; write?: AdminSection[]; deliveryPermissions?: string[] },
  ) {
    requireManager(req);
    const id = roleId(role);
    if (id === administratorRole) throw new BadRequestException('管理员权限固定为全部权限。');
    const deliveryPermissions = Array.isArray(body.deliveryPermissions)
      ? [...new Set(body.deliveryPermissions.filter((code) => DELIVERY_PERMISSIONS.some((item) => item.code === code)))]
      : [];
    if (!Array.isArray(body.read) || !Array.isArray(body.write) ||
      body.read.some((section) => !adminSections.includes(section)) ||
      body.write.some((section) => !editableAdminSections.includes(section)) ||
      !body.read.length && !body.write.length && !deliveryPermissions.length) {
      throw new BadRequestException('请至少保留一项权限。');
    }
    const permissions = {
      read: [...new Set([...body.read, ...body.write])],
      write: [...new Set(body.write)],
    };
    const entries = await this.platform.roles.list();
    const current = entries.find((entry) => entry.bizID === id);
    if (!current?.name) throw new BadRequestException('角色不存在。');
    const suffix = randomUUID().replace(/-/g, '').slice(0, 16);
    const deliveryKey = deliveryRoleKey(id);
    const finalDeliveryPermissions = deliveryKey
      ? [...deliveryPermissionsForRole(id)]
      : deliveryPermissions;
    const nextId = deliveryKey
      ? deliveryRoleId(deliveryKey, permissions, suffix)
      : customRoleId(permissions, suffix, deliveryPermissions);
    if (nextId === id) return { id, label: current.name, ...permissions, deliveryPermissions: finalDeliveryPermissions };
    const beforePermissions = customRolePermissions(id) ?? {
      read: [...adminSections],
      write: [...editableAdminSections],
    };
    const changes = permissionChanges(
      { ...beforePermissions, deliveryPermissions: [...deliveryPermissionsForRole(id)] },
      { read: permissions.read, write: permissions.write, deliveryPermissions: finalDeliveryPermissions },
    );
    await this.platform.roles.create({ role: { name: current.name, bizID: nextId } });
    await this.migrateMembers(id, nextId);
    await this.platform.roles.delete(id);
    if (changes.length) {
      const actor = actorOf(req);
      await this.audit.log({
        action: 'role_update',
        actorId: actor.id,
        actorName: actor.name,
        roleId: nextId,
        roleName: current.name,
        summary: '修改角色「' + current.name + '」的权限',
        detail: { changedPermissions: changes },
      });
    }
    return { id: nextId, label: current.name, ...permissions, deliveryPermissions: finalDeliveryPermissions };
  }

  @Get('users')
  @Header('Cache-Control', 'private, no-store')
  async search(@Req() req: Request, @Query('query') query?: string) {
    requireManager(req);
    if (typeof query !== 'string' || !query.trim() || query.length > 80) throw new BadRequestException('请输入姓名或邮箱。');
    const response = await this.platform.search.search({
      query: query.trim(), includeExternalUser: false, pageSize: 20,
      filters: { userParam: { commonParam: { searchable: true, pageSize: 20 } } },
    });
    const accounts = (response.result.userResult?.items ?? [])
      .map(account)
      .filter((user) => user !== undefined);
    const { users } = await this.userAssignments();
    const roleMap = new Map(users.map((user) => [user.id, user.roleIds]));
    return accounts.map((user) => ({ ...user, roleIds: roleMap.get(user.id) ?? [] }));
  }

  @Get('assignments')
  @Header('Cache-Control', 'private, no-store')
  async assignments(@Req() req: Request, @Query('page') page?: string) {
    requireManager(req);
    if (page !== undefined && (typeof page !== 'string' || !/^[1-9]\d{0,4}$/.test(page))) throw new BadRequestException('页码无效。');
    const { users, incomplete } = await this.userAssignments();
    const current = page ? Number(page) : 1;
    const pageSize = 20;
    const start = (current - 1) * pageSize;
    return {
      users: users.slice(start, start + pageSize),
      total: users.length,
      hasMore: start + pageSize < users.length,
      incomplete,
    };
  }

  @Post('assignments')
  async saveAssignment(@Req() req: Request, @Body() body: { id?: string; roleIds?: string[] }) {
    requireManager(req);
    if (typeof body?.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(body.id) || !Array.isArray(body.roleIds)) {
      throw new BadRequestException('请选择使用人和角色。');
    }
    const id = body.id;
    const roleIds = [...new Set(body.roleIds.filter((role): role is string => typeof role === 'string'))];
    const { catalog, users } = await this.userAssignments();
    const selectable = new Set(catalog.map((role) => role.id));
    const desired = catalog.map((role) => role.id).filter((roleId) => roleIds.includes(roleId));
    if (!desired.length) throw new BadRequestException('请至少选择一个角色。');
    if (roleIds.some((roleId) => !selectable.has(roleId))) throw new BadRequestException('包含不可配置的角色。');
    const current = users.find((user) => user.id === id)?.roleIds ?? [];
    const addedRoleIds = desired.filter((roleId) => !current.includes(roleId));
    const removedRoleIds = current.filter((roleId) => !desired.includes(roleId));
    for (const roleId of addedRoleIds) {
      await this.platform.members.add(roleId, { members: { userList: [{ userID: id }] } });
    }
    for (const roleId of removedRoleIds) {
      await this.platform.members.remove(roleId, { members: { userList: [{ userID: id }] } });
    }
    if (addedRoleIds.length || removedRoleIds.length) {
      const target = users.find((user) => user.id === id);
      let targetName = target?.name;
      if (!targetName || targetName === id) {
        targetName = (await this.memberNames([id])).get(id) || targetName || id;
      }
      const addedRoles = auditRoleRefs(catalog, addedRoleIds);
      const removedRoles = auditRoleRefs(catalog, removedRoleIds);
      const parts: string[] = [];
      if (addedRoles.length) parts.push('分配角色：' + addedRoles.map((role) => role.label).join('、'));
      if (removedRoles.length) parts.push('移除角色：' + removedRoles.map((role) => role.label).join('、'));
      const actor = actorOf(req);
      await this.audit.log({
        action: 'user_roles',
        actorId: actor.id,
        actorName: actor.name,
        targetUserId: id,
        targetUserName: targetName,
        summary: '给使用人「' + targetName + '」' + parts.join('；'),
        detail: { addedRoles, removedRoles },
      });
    }
    return { id, roleIds: desired };
  }

  @Delete('assignments/:id')
  async removeAssignment(@Req() req: Request, @Param('id') id: string) {
    requireManager(req);
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new BadRequestException('请选择使用人。');
    const { catalog, users } = await this.userAssignments();
    const current = users.find((user) => user.id === id)?.roleIds ?? [];
    for (const roleId of current) {
      await this.platform.members.remove(roleId, { members: { userList: [{ userID: id }] } });
    }
    if (current.length) {
      const target = users.find((user) => user.id === id);
      let targetName = target?.name;
      if (!targetName || targetName === id) {
        targetName = (await this.memberNames([id])).get(id) || targetName || id;
      }
      const removedRoles = auditRoleRefs(catalog, current);
      const actor = actorOf(req);
      await this.audit.log({
        action: 'user_roles',
        actorId: actor.id,
        actorName: actor.name,
        targetUserId: id,
        targetUserName: targetName,
        summary: '移除使用人「' + targetName + '」的角色：' +
          removedRoles.map((role) => role.label).join('、'),
        detail: { removedRoles },
      });
    }
    return { ok: true };
  }

  @Get('audit-logs')
  @Header('Cache-Control', 'private, no-store')
  async auditLogs(@Req() req: Request, @Query('page') page?: string) {
    requireManager(req);
    if (page !== undefined && (typeof page !== 'string' || !/^[1-9]\d{0,4}$/.test(page))) throw new BadRequestException('页码无效。');
    return this.audit.list(page ? Number(page) : 1, 20);
  }

  @Get(':role/members')
  @Header('Cache-Control', 'private, no-store')
  async members(@Req() req: Request, @Param('role') role: string, @Query('page') page?: string) {
    requireManager(req);
    if (page !== undefined && (typeof page !== 'string' || !/^[1-9]\d{0,4}$/.test(page))) throw new BadRequestException('页码无效。');
    const result = await this.platform.members.list(roleId(role), { type: 'User', page: page ? Number(page) : 1, pageSize: 30 });
    const users = (result.members.userList ?? []).map(account).filter((user) => user !== undefined);
    const unnamedIds = users.filter((user) => user.name === user.id).map((user) => user.id);
    const names = await this.memberNames([...new Set(unnamedIds)]);
    // The directory can omit profiles. An incomplete response must not look like a revoked grant.
    const incomplete = users.length < (result.members.userList?.length ?? 0) ||
      (Number(page ?? 1) === 1 && users.length === 0 && result.total > 0);
    return { users: users.map((user) => ({ ...user, name: names.get(user.id) ?? user.name })), hasMore: result.hasMore, incomplete };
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
    const catalog = await this.roleCatalog();
    const roleRef = { id, label: catalog.find((item) => item.id === id)?.label ?? role };
    const targetName = (await this.memberNames([body.id])).get(body.id) || body.id;
    const actor = actorOf(req);
    await this.audit.log({
      action: 'user_roles',
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: body.id,
      targetUserName: targetName,
      summary: body.operation === 'add'
        ? '给使用人「' + targetName + '」分配角色：' + roleRef.label
        : '移除使用人「' + targetName + '」的角色：' + roleRef.label,
      detail: body.operation === 'add'
        ? { addedRoles: [roleRef] }
        : { removedRoles: [roleRef] },
    });
    return { ok: true };
  }

  private async migrateMembers(from: string, to: string) {
    let page = 1;
    for (;;) {
      const result = await this.platform.members.list(from, { type: 'User', page, pageSize: 500 });
      const members = result.members.userList ?? [];
      if (members.length) {
        await this.platform.members.add(to, { members: { userList: members.map((member) => ({ userID: member.userID })) } });
      }
      if (!result.hasMore || !members.length) break;
      page += 1;
    }
    for (;;) {
      const result = await this.platform.members.list(from, { type: 'User', page: 1, pageSize: 500 });
      const members = result.members.userList ?? [];
      if (members.length) {
        await this.platform.members.remove(from, { members: { userList: members.map((member) => ({ userID: member.userID })) } });
      }
      if (!members.length) break;
    }
  }
}
