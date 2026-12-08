import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

import { PROJECT_STATUSES, WARRANTY_START_RULES } from '@shared/delivery-source/api.interface';
import type { ProjectListParams, SaveProjectRequest } from '@shared/delivery-source/api.interface';

const emptyToUndefined = ({
  obj,
  key,
  value,
}: {
  obj: Record<string, unknown>;
  key: string;
  value: unknown;
}): unknown => (obj[key] === '' ? undefined : value);

export class ProjectQueryDto implements ProjectListParams {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize?: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @IsIn(PROJECT_STATUSES)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;
}

export class CreateProjectDto implements SaveProjectRequest {
  @IsString()
  @MinLength(1, { message: '项目名称不能为空' })
  @MaxLength(200)
  name!: string;

  @IsString()
  @MinLength(1, { message: '详细地址不能为空' })
  @MaxLength(255)
  address!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(32)
  province?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(32)
  city?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(32)
  district?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  customerId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  managerContactId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  siteContactId?: string;

  @IsOptional()
  @IsIn(PROJECT_STATUSES)
  status?: 'lead' | 'active' | 'building' | 'operating' | 'disabled';

  @IsOptional()
  @IsBoolean()
  needSiteVisit?: boolean;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  gridId?: string;

  @IsOptional()
  @IsIn(WARRANTY_START_RULES)
  warrantyStartRule?: 'after_delivery' | 'after_commissioning' | 'after_acceptance';

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(255)
  projectTags?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(255)
  remark?: string;
}

export class UpdateProjectDto implements Partial<SaveProjectRequest> {
  @IsOptional()
  @IsString()
  @MinLength(1, { message: '项目名称不能为空' })
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(1, { message: '详细地址不能为空' })
  @MaxLength(255)
  address?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(32)
  province?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(32)
  city?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(32)
  district?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  customerId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  managerContactId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  siteContactId?: string;

  @IsOptional()
  @IsIn(PROJECT_STATUSES)
  status?: 'lead' | 'active' | 'building' | 'operating' | 'disabled';

  @IsOptional()
  @IsBoolean()
  needSiteVisit?: boolean;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  gridId?: string;

  @IsOptional()
  @IsIn(WARRANTY_START_RULES)
  warrantyStartRule?: 'after_delivery' | 'after_commissioning' | 'after_acceptance';

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(255)
  projectTags?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(255)
  remark?: string;
}

export class UpdateProjectStatusDto {
  @IsIn(PROJECT_STATUSES, { message: '项目状态取值不合法' })
  status!: 'lead' | 'active' | 'building' | 'operating' | 'disabled';
}
