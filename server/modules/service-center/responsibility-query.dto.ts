import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import type { ResponsibilityClauseQuery, ResponsibilityLedgerQuery } from '@shared/api.interface';
import { RESPONSIBILITY_SOURCES, RESPONSIBILITY_TYPES } from '@shared/api.interface';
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
