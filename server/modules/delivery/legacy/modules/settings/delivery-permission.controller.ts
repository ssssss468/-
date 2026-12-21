import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import {
  DELIVERY_PERMISSIONS,
  isDeliveryPermissionCode,
} from '@shared/delivery-source/permissions';
import { AuthorizationSDK } from '@lark-apaas/fullstack-nestjs-core';
import { deliveryBuiltinRoles, deliveryRoleKey } from '@shared/admin-access';
import {
  CreateDeliveryRoleDto,
  MutateDeliveryRoleMemberDto,
  UpdateDeliveryRoleDto,
} from './delivery-permission.dto';
import {
  DeliveryPermissionService,
  type DeliveryRoleWithMembers,
  type InternalStaffSearchItem,
} from './delivery-permission.service';

const ADMIN_ROLE = 'aiservice_admin';

@Controller('api/delivery-migrated/settings/delivery-permissions')
@NeedLogin()
export class DeliveryPermissionController {
  constructor(
    private readonly deliveryPermissionService: DeliveryPermissionService,
  ) {}

  @Get('catalog')
  catalog(@Req() req: Request) {
    this.requireAdmin(req);
    return DELIVERY_PERMISSIONS;
  }

  @Get('roles')
  listRoles(@Req() req: Request): Promise<DeliveryRoleWithMembers[]> {
    this.requireAdmin(req);
    return this.deliveryPermissionService.listRoles();
  }

  @Post('roles')
  createRole(
    @Req() req: Request,
    @Body() dto: CreateDeliveryRoleDto,
  ) {
    this.requireAdmin(req);
    return this.deliveryPermissionService.createRole({
      name: dto.name,
      remark: dto.remark,
    });
  }

  @Put('roles/:id')
  updateRole(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateDeliveryRoleDto,
  ): Promise<DeliveryRoleWithMembers> {
    this.requireAdmin(req);
    if (dto.permissionCodes) {
      const invalid = dto.permissionCodes.find(
        code => !isDeliveryPermissionCode(code),
      );
      if (invalid) {
        throw new BadRequestException(`无效的权限点：${invalid}`);
      }
    }
    return this.deliveryPermissionService.updateRole(id, {
      name: dto.name,
      remark: dto.remark,
      permissionCodes: dto.permissionCodes,
    });
  }

  @Delete('roles/:id')
  deleteRole(@Req() req: Request, @Param('id') id: string) {
    this.requireAdmin(req);
    return this.deliveryPermissionService.deleteRole(id);
  }

  @Get('roles/:id/members')
  listMembers(@Req() req: Request, @Param('id') id: string) {
    this.requireAdmin(req);
    return this.deliveryPermissionService.listMembers(id);
  }

  @Post('members')
  mutateMember(
    @Req() req: Request,
    @Body() dto: MutateDeliveryRoleMemberDto,
  ) {
    this.requireAdmin(req);
    if (dto.operation === 'add') {
      return this.deliveryPermissionService.addMember(dto.roleId, dto.staffId);
    }
    return this.deliveryPermissionService.removeMember(dto.roleId, dto.staffId);
  }

  @Get('internal-staff')
  searchInternalStaff(
    @Req() req: Request,
    @Query('query') query?: string,
  ): Promise<InternalStaffSearchItem[]> {
    this.requireAdmin(req);
    return this.deliveryPermissionService.searchInternalStaff(query ?? '');
  }

  private requireAdmin(req: Request): void {
    const roles = req.userContext.roles;
    const isAdmin = roles?.some(role => [ADMIN_ROLE].includes(role));
    if (!isAdmin) {
      throw new ForbiddenException('仅管理员可配置交付工单权限');
    }
  }
}

@Controller('api/delivery-migrated')
@NeedLogin()
export class InternalStaffRolesController {
  constructor(
    private readonly deliveryPermissionService: DeliveryPermissionService,
    private readonly platform: AuthorizationSDK,
  ) {}

  @Get('internal-staff/roles')
  roles(
    @Query('staffIds') staffIds?: string,
  ): Promise<Record<string, string[]>> {
    const ids = (staffIds ?? '')
      .split(',')
      .map(id => id.trim())
      .filter(id => !!id);
    return this.roleNames(ids);
  }

  private async roleNames(ids: string[]): Promise<Record<string, string[]>> {
    const result = await this.deliveryPermissionService.roleNamesForStaff(ids);
    if (!ids.length) return result;
    const roleEntries = await this.platform.roles.list();
    const roleMap = new Map(roleEntries.map((role) => [role.bizID, role.name]));
    for (const role of deliveryBuiltinRoles) roleMap.set(role.id, role.label);
    const staffIds = await this.deliveryPermissionService.platformUserIdsForStaff(ids);
    const usersByPlatformId = new Map(staffIds.map((item) => [item.staffId, item.platformUserId]));
    const deliveryRoles = roleEntries.filter((role) =>
      role.bizID && (role.bizID === 'aiservice_admin' || deliveryRoleKey(role.bizID)),
    );
    for (const role of deliveryRoles) {
      const members = await this.platform.members.list(role.bizID, { type: 'User', page: 1, pageSize: 500 }).catch(() => undefined);
      for (const member of members?.members.userList ?? []) {
        const userId = member.userID ?? member.user_id ?? member.miaodaUserID;
        if (!userId) continue;
        for (const [staffId, platformUserId] of usersByPlatformId) {
          if (platformUserId === userId && !result[staffId].includes(role.name)) result[staffId].push(role.name);
        }
      }
    }
    return result;
  }
}
