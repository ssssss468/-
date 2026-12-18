import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type {
  FieldValue,
  HandoverRequest,
  ListQuery,
  SaveRecordRequest,
} from '@shared/api.interface';
import {
  RESPONSIBILITY_EXPIRIES,
  RESPONSIBILITY_STATUSES,
  RESPONSIBILITY_TYPES,
  AFTER_SALES_OWNER_LABELS,
} from '@shared/api.interface';
export class ListQueryDto implements ListQuery {
  @IsOptional() @IsString() @MaxLength(200) search?: string;
  @IsOptional() @IsString() @MaxLength(2000) cursor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) pageSize?: number;
  @IsOptional() @IsString() @MaxLength(80) status?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional() @IsString() @MaxLength(80) grid?: string;
  @IsOptional() @IsString() @MaxLength(12000) gridIds?: string;
  @IsOptional() @IsString() @MaxLength(80) owner?: string;
  @IsOptional() @IsString() @IsIn(Object.keys(AFTER_SALES_OWNER_LABELS)) responsibility?: string;
  @IsOptional() @IsString() @MaxLength(80) projectId?: string;
  @IsOptional() @IsString() @MaxLength(200) projectName?: string;
  @IsOptional() @IsString() @MaxLength(80) softwareSystem?: string;
  @IsOptional() @IsString() @MaxLength(100) softwareType?: string;
  @IsOptional() @IsString() @MaxLength(80) partyId?: string;
  @IsOptional() @IsString() @MaxLength(80) contactId?: string;
  @IsOptional() @IsString() @MaxLength(80) providerId?: string;
  @IsOptional()
  @Transform(({ obj, key }) =>
    obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key],
  )
  @IsBoolean()
  demo?: boolean;
  @IsOptional()
  @Transform(({ obj, key }) =>
    obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key],
  )
  @IsBoolean()
  all?: boolean;
}
export class ResponsibilityQueryDto extends ListQueryDto {
  @IsOptional() @IsString() @IsIn(RESPONSIBILITY_TYPES) type?: string;
  @IsOptional()
  @IsString()
  @IsIn(RESPONSIBILITY_STATUSES)
  declare status?: string;
  @IsOptional() @IsString() @IsIn(['待核实', '已核实']) verification?: string;
  @IsOptional() @IsString() @IsIn(RESPONSIBILITY_EXPIRIES) expiry?:
    'next30' | 'expired' | 'undated';
}
class ProjectContactDto {
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsString() @MaxLength(40) phone!: string;
}
export class SaveRecordDto implements SaveRecordRequest {
  @IsObject() values!: Record<string, FieldValue>;
  @IsUUID('4') requestId!: string;
  @IsOptional() @IsString() @Matches(/^\d{1,30}$/) feishuUserId?: string;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => ProjectContactDto)
  projectContact?: ProjectContactDto;
}
export class HandoverDto implements HandoverRequest {
  @IsString() @MaxLength(80) oldRelationId!: string;
  @IsString() @MaxLength(80) newPartyId!: string;
  @IsString() @MaxLength(10) effectiveDate!: string;
  @IsString() @MaxLength(1000) scope!: string;
  @IsString() @MaxLength(2000) note!: string;
  @IsArray() @IsString({ each: true }) contactRelationIds!: string[];
  @IsUUID('4') requestId!: string;
}
