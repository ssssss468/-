import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import type {
  ChatSimpleDTO,
  FilterParams,
  MemberMutationData,
  UserSimpleDTO,
} from '@lark-apaas/fullstack-nestjs-core';
import type { DepartmentMutationDTO } from '@lark-apaas/nestjs-authzpaas';

/** 平台支持的成员类型，与 SDK MemberType 取值一致 */
export const MEMBER_TYPES = [
  'User',
  'Department',
  'GroupChat',
  'Tenant',
  'PresetGroup',
  'Public',
  'AllEmployee',
] as const;

export class CreateRolePayloadDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  @IsNotEmpty()
  bizID!: string;
}

/** POST /api/settings/roles */
export class CreateRoleDto {
  @ValidateNested()
  @Type(() => CreateRolePayloadDto)
  role!: CreateRolePayloadDto;
}

export class UpdateRolePayloadDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

/** PUT /api/settings/roles/:bizID */
export class UpdateRoleDto {
  @ValidateNested()
  @Type(() => UpdateRolePayloadDto)
  role!: UpdateRolePayloadDto;
}

/** 成员变更数据：按类型分组，不是扁平数组 */
export class MemberMutationDto implements MemberMutationData {
  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  @Type(() => Object)
  userList?: UserSimpleDTO[];

  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  @Type(() => Object)
  departmentList?: DepartmentMutationDTO[];

  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  @Type(() => Object)
  groupChatList?: ChatSimpleDTO[];

  @IsOptional()
  @IsBoolean()
  isContainsAdmin?: boolean;
}

/** POST /api/settings/roles/:bizID/members */
export class AddMembersDto {
  @ValidateNested()
  @Type(() => MemberMutationDto)
  members!: MemberMutationDto;
}

/** POST /api/settings/roles/:bizID/members/batch_remove */
export class RemoveMembersDto {
  @ValidateNested()
  @Type(() => MemberMutationDto)
  members!: MemberMutationDto;
}

/** POST /api/settings/roles/search */
export class SearchMembersDto {
  @IsString()
  @IsNotEmpty()
  query!: string;

  @IsOptional()
  @IsObject()
  filters?: FilterParams;

  @IsOptional()
  @IsBoolean()
  includeExternalUser?: boolean;

  @IsOptional()
  @IsBoolean()
  includeExternalGroup?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
}

/** GET /api/settings/roles/:bizID/members */
export class ListMembersQueryDto {
  @IsOptional()
  @IsIn([...MEMBER_TYPES])
  type?: 'User' | 'Department' | 'GroupChat' | 'Tenant' | 'PresetGroup' | 'Public' | 'AllEmployee';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;
}
