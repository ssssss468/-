import { Injectable } from '@nestjs/common';
import {
  AuthorizationSDK,
  type ForceRoleDTO,
  type ListMembersResponse,
  type SearchResponse,
} from '@lark-apaas/fullstack-nestjs-core';

import type {
  AddMembersDto,
  CreateRoleDto,
  ListMembersQueryDto,
  RemoveMembersDto,
  SearchMembersDto,
  UpdateRoleDto,
} from './role-management.dto';

/**
 * 运行态角色目录与成员管理。
 * 一律通过 AuthorizationSDK 操作平台角色，不落地任何本地角色/成员存储。
 * 调用者身份由 SDK 从请求上下文取得，DTO 不暴露 userID。
 */
@Injectable()
export class RoleManagementService {
  constructor(private readonly authzSDK: AuthorizationSDK) {}

  listRoles(): Promise<ForceRoleDTO[]> {
    return this.authzSDK.roles.list();
  }

  getRole(bizID: string): Promise<ForceRoleDTO> {
    return this.authzSDK.roles.get(bizID);
  }

  createRole(dto: CreateRoleDto): Promise<{ bizID: string; apiID: string }> {
    return this.authzSDK.roles.create(dto);
  }

  updateRole(bizID: string, dto: UpdateRoleDto): Promise<unknown> {
    return this.authzSDK.roles.update(bizID, dto);
  }

  deleteRole(bizID: string): Promise<unknown> {
    return this.authzSDK.roles.delete(bizID);
  }

  listMembers(
    bizID: string,
    query: ListMembersQueryDto,
  ): Promise<ListMembersResponse> {
    return this.authzSDK.members.list(bizID, query);
  }

  addMembers(bizID: string, dto: AddMembersDto): Promise<unknown> {
    return this.authzSDK.members.add(bizID, dto);
  }

  removeMembers(bizID: string, dto: RemoveMembersDto): Promise<unknown> {
    return this.authzSDK.members.remove(bizID, dto);
  }

  clearMembers(bizID: string): Promise<unknown> {
    return this.authzSDK.members.clear(bizID);
  }

  searchMembers(dto: SearchMembersDto): Promise<SearchResponse> {
    return this.authzSDK.search.search(dto);
  }
}
