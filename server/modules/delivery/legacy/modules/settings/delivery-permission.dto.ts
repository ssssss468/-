import {
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import type {
  DeliveryRoleInput,
  DeliveryRoleUpdateInput,
} from './delivery-permission.service';

export class CreateDeliveryRoleDto implements DeliveryRoleInput {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  remark?: string;
}

export class UpdateDeliveryRoleDto implements DeliveryRoleUpdateInput {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  remark?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissionCodes?: string[];
}

export const DELIVERY_ROLE_MEMBER_OPERATIONS = ['add', 'remove'] as const;

export class MutateDeliveryRoleMemberDto {
  @IsString()
  @IsNotEmpty()
  roleId!: string;

  @IsString()
  @IsNotEmpty()
  staffId!: string;

  @IsIn([...DELIVERY_ROLE_MEMBER_OPERATIONS])
  operation!: 'add' | 'remove';
}
