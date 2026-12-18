import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { Transform, type TransformFnParams } from 'class-transformer';
import type { CreateResponsibilityBatchRequest, ContractResponsibilityBatchQuery, ContractResponsibilityQuery, ResponsibilityClauseQuery, ResponsibilityLedgerQuery } from '@shared/api.interface';
import { CLAUSE_VERIFICATION_STATUSES, RESPONSIBILITY_SOURCES, RESPONSIBILITY_TYPES, SERVICE_CONTRACT_TYPES } from '@shared/api.interface';
import { ListQueryDto, ResponsibilityQueryDto } from './service-center.dto';

export class ResponsibilityLedgerQueryDto extends ResponsibilityQueryDto implements ResponsibilityLedgerQuery {
  @IsOptional() @IsString() @Matches(/^rec[a-zA-Z0-9]+$/) clauseId?: string;
  @IsOptional() @IsString() @IsIn(RESPONSIBILITY_SOURCES) recordSource?: string;
}
export class ResponsibilityClauseQueryDto extends ListQueryDto implements ResponsibilityClauseQuery {
  @IsOptional() @IsString() @IsIn(RESPONSIBILITY_TYPES) type?: string;
  @IsOptional() @IsString() @MaxLength(256) contractNo?: string;
  @IsOptional() @IsString() @IsIn(['待核实', '已核实', '已停用']) declare status?: string;
}

export class ContractResponsibilityQueryDto extends ResponsibilityQueryDto implements ContractResponsibilityQuery {
  @IsOptional() @IsString() @IsIn(SERVICE_CONTRACT_TYPES) contractType?: string;
  @IsOptional() @IsString() @IsIn(CLAUSE_VERIFICATION_STATUSES) clauseStatus?: string;
  @IsOptional() @IsString() @IsIn(RESPONSIBILITY_SOURCES) recordSource?: string;
  @IsOptional() @IsBoolean()
  @Transform(({ obj, key }: TransformFnParams) => obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key])
  refresh?: boolean;
}

export class ContractResponsibilityBatchQueryDto extends ContractResponsibilityQueryDto implements ContractResponsibilityBatchQuery {
  @IsOptional() @IsString() @MaxLength(256) contractNo?: string;
  @IsOptional() @IsBoolean()
  @Transform(({ obj, key }: TransformFnParams) => obj[key] === 'true' ? true : obj[key] === 'false' ? false : obj[key])
  unassigned?: boolean;
}

export class CreateResponsibilityBatchDto implements CreateResponsibilityBatchRequest {
  @IsString() @MinLength(1) @MaxLength(256) contractNo!: string;
  @IsString() @Matches(/^rec[a-zA-Z0-9]+$/) clauseId!: string;
  @IsOptional() @IsString() @Matches(/^rec[a-zA-Z0-9]+$/) projectId?: string;
  @IsOptional() @IsString() @MaxLength(100) outboundNo?: string;
  @IsString() @MinLength(1) @MaxLength(1000) startRule!: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) startDate!: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) endDate!: string;
  @IsUUID('4') requestId!: string;
}
