import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  CanRole,
  type ForceRoleDTO,
  type ListMembersResponse,
  type SearchResponse,
} from '@lark-apaas/fullstack-nestjs-core';

import {
  AddMembersDto,
  CreateRoleDto,
  ListMembersQueryDto,
  RemoveMembersDto,
  SearchMembersDto,
  UpdateRoleDto,
} from './role-management.dto';
import { RoleManagementService } from './role-management.service';

/** 角色目录与成员管理，仅管理员可用 */
@Controller(['api/delivery-migrated/settings/roles', 'openapi/employee/delivery-migrated/settings/roles'])
export class RoleManagementController {
  constructor(
    private readonly roleManagementService: RoleManagementService,
  ) {}

  @Get()
  @CanRole(['aiservice_admin'])
  listRoles(): Promise<ForceRoleDTO[]> {
    return this.roleManagementService.listRoles();
  }

  @Post()
  @CanRole(['aiservice_admin'])
  createRole(@Body() dto: CreateRoleDto): Promise<unknown> {
    return this.roleManagementService.createRole(dto);
  }

  // 静态路由必须放在动态 :bizID 路由之前
  @Post('search')
  @CanRole(['aiservice_admin'])
  searchMembers(@Body() dto: SearchMembersDto): Promise<SearchResponse> {
    return this.roleManagementService.searchMembers(dto);
  }

  @Get(':bizID')
  @CanRole(['aiservice_admin'])
  getRole(@Param('bizID') bizID: string): Promise<ForceRoleDTO> {
    return this.roleManagementService.getRole(bizID);
  }

  @Put(':bizID')
  @CanRole(['aiservice_admin'])
  updateRole(
    @Param('bizID') bizID: string,
    @Body() dto: UpdateRoleDto,
  ): Promise<unknown> {
    return this.roleManagementService.updateRole(bizID, dto);
  }

  @Delete(':bizID')
  @CanRole(['aiservice_admin'])
  deleteRole(@Param('bizID') bizID: string): Promise<unknown> {
    return this.roleManagementService.deleteRole(bizID);
  }

  @Get(':bizID/members')
  @CanRole(['aiservice_admin'])
  listMembers(
    @Param('bizID') bizID: string,
    @Query() query: ListMembersQueryDto,
  ): Promise<ListMembersResponse> {
    return this.roleManagementService.listMembers(bizID, query);
  }

  @Post(':bizID/members')
  @CanRole(['aiservice_admin'])
  addMembers(
    @Param('bizID') bizID: string,
    @Body() dto: AddMembersDto,
  ): Promise<unknown> {
    return this.roleManagementService.addMembers(bizID, dto);
  }

  @Post(':bizID/members/batch_remove')
  @CanRole(['aiservice_admin'])
  removeMembers(
    @Param('bizID') bizID: string,
    @Body() dto: RemoveMembersDto,
  ): Promise<unknown> {
    return this.roleManagementService.removeMembers(bizID, dto);
  }

  @Delete(':bizID/members')
  @CanRole(['aiservice_admin'])
  clearMembers(@Param('bizID') bizID: string): Promise<unknown> {
    return this.roleManagementService.clearMembers(bizID);
  }
}
