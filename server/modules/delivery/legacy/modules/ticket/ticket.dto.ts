import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import { DELIVERY_NODE_STATUS_FILTERS } from '@shared/delivery-source/node-status';
import { Transform, Type } from 'class-transformer';
import {
  IsISO8601,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsObject,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import {
  ACCEPT_MODES,
  ACTION_RESULTS,
  CHECKOUT_TYPES,
  DISPATCH_OP_TYPES,
  DISPATCH_REASONS,
  FAULT_REASONS,
  LOCATION_ABNORMALS,
  SURVEY_CONCLUSIONS,
  TICKET_PRIORITIES,
  TICKET_SOURCES,
  TICKET_STATUSES,
  TICKET_TYPES,
  type UpdateTicketInfoRequest,
  type AcceptTicketRequest,
  type AcceptanceRequest,
  type CancelTicketRequest,
  type CheckinRequest,
  type CheckoutRequest,
  type CompleteRequest,
  type CreateAftersalesTicketRequest,
  type CreateDeliveryTicketRequest,
  type CreateSurveyTicketRequest,
  type DispatchTicketRequest,
  type FaultHandleRequest,
  type InspectionSubmitRequest,
  type ProcedureSubmitRequest,
  type ProjectConfirmRequest,
  type RespondTicketRequest,
  type ReviewRequest,
  type SurveyConfirmRequest,
  type SurveySubmitRequest,
  type TicketListParams,
} from '@shared/delivery-source/api.interface';

const emptyToUndefined = ({
  obj,
  key,
  value,
}: {
  obj: Record<string, unknown>;
  key: string;
  value: unknown;
}): unknown => (obj[key] === '' ? undefined : value);

export class TicketListQueryDto implements TicketListParams {
  @IsOptional() @Transform(emptyToUndefined) @IsString() @MaxLength(100) ticketNo?:string;
  @IsOptional() @Transform(emptyToUndefined) @IsString() @MaxLength(200) projectName?:string;
  @IsOptional() @Transform(emptyToUndefined) @IsString() @MaxLength(100) projectManagerName?:string;
  @IsOptional() @Transform(emptyToUndefined) @IsString() @MaxLength(100) salesUserId?:string;
  @IsOptional() @Transform(emptyToUndefined) @IsString() @MaxLength(100) salesName?:string;
  @IsOptional() @Transform(emptyToUndefined) @IsString() @MaxLength(100) contractNo?:string;
  @IsOptional() @Transform(emptyToUndefined) @IsIn(['construction','debugging','acceptance']) currentNode?:string;
  @IsOptional() @Transform(emptyToUndefined) @IsIn([...DELIVERY_NODE_STATUS_FILTERS.construction]) constructionStatus?:string;
  @IsOptional() @Transform(emptyToUndefined) @IsIn([...DELIVERY_NODE_STATUS_FILTERS.debugging]) debuggingStatus?:string;
  @IsOptional() @Transform(emptyToUndefined) @IsIn([...DELIVERY_NODE_STATUS_FILTERS.acceptance]) acceptanceStatus?:string;
  @IsOptional() @Transform(emptyToUndefined) @IsISO8601() createdFrom?:string;
  @IsOptional() @Transform(emptyToUndefined) @IsISO8601() createdTo?:string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn([...TICKET_TYPES])
  ticketType?: 'survey' | 'delivery' | 'aftersales';

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn([...TICKET_STATUSES])
  status?:
    | 'pending_dispatch'
    | 'pending_accept'
    | 'accepted'
    | 'appointed'
    | 'in_progress'
    | 'pending_acceptance'
    | 'pending_follow_up'
    | 'pending_settle'
    | 'closed'
    | 'cancelled'
    | 'pending_construction'
    | 'pending_customer_acceptance'
    | 'pending_subsystem'
    | 'pending_debug_approval'
    | 'pending_debugging'
    | 'pending_internal_acceptance'
    | 'completed';

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  keyword?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  handlerStaffId?: string;
}

export class CreateSurveyTicketDto implements CreateSurveyTicketRequest {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsString()
  contractId?: string;

  /** 关联联系人档案；传值时用档案中的姓名电话回填 */
  @IsOptional()
  @IsUUID()
  contactId?: string;

  @IsString()
  @IsNotEmpty({ message: '联系人不能为空' })
  @MaxLength(100)
  contactName!: string;

  @IsString()
  @IsNotEmpty({ message: '联系电话不能为空' })
  @MaxLength(20)
  contactPhone!: string;

  @IsOptional()
  @IsString()
  expectAt?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsIn([...TICKET_PRIORITIES])
  priority?: 'P1' | 'P2' | 'P3' | 'P4';

  @IsOptional()
  @IsString()
  @MaxLength(32)
  province?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  district?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  serviceAddress?: string;
}

export class CreateDeliveryTicketDto implements CreateDeliveryTicketRequest {
  @IsOptional() @IsIn(['map', 'text']) addressSource?: 'map' | 'text';
  @IsUUID() contractId!: string;
  @IsOptional() @IsString() projectId?: string;
  /** 关联订单已从创建页移除：可选透传，服务端以合同行 orderNo 为准。 */
  @IsOptional() @IsString() @MaxLength(100) orderNo?: string;
  @IsBoolean() needConstruction!: boolean;
  @Transform(({ value }) => normalizeDebugMode(value) ?? value)
  @IsIn(['onsite', 'none']) debugMode!: 'onsite' | 'none';
  @IsObject() source!: CreateDeliveryTicketRequest['source'];
  @IsObject() values!: CreateDeliveryTicketRequest['values'];
}

export class CreateAftersalesTicketDto implements CreateAftersalesTicketRequest {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsString()
  @IsNotEmpty({ message: '项目不能为空' })
  projectId!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  deviceIds?: string[];

  /** 关联联系人档案；传值时用档案中的姓名电话回填 */
  @IsOptional()
  @IsUUID()
  contactId?: string;

  @IsString()
  @IsNotEmpty({ message: '联系人不能为空' })
  @MaxLength(100)
  contactName!: string;

  @IsString()
  @IsNotEmpty({ message: '联系电话不能为空' })
  @MaxLength(20)
  contactPhone!: string;

  @IsIn([...TICKET_SOURCES])
  source!:
    | 'phone'
    | 'wechat_portal'
    | 'customer_portal'
    | 'internal_agent'
    | 'dealer_report'
    | 'provider_report'
    | 'system_auto'
    | 'survey_to_aftersales';

  @IsOptional()
  @IsString()
  @MaxLength(255)
  problemTypes?: string;

  @IsString()
  @IsNotEmpty({ message: '问题描述不能为空' })
  description!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  faultPhotos?: string[];

  @IsOptional()
  @IsIn([...TICKET_PRIORITIES])
  priority?: 'P1' | 'P2' | 'P3' | 'P4';

  @IsOptional()
  @IsString()
  @MaxLength(255)
  serviceAddress?: string;

  @IsOptional()
  @IsString()
  expectAt?: string;
}

export class DispatchTicketDto implements DispatchTicketRequest {
  @IsIn([...DISPATCH_OP_TYPES])
  opType!: 'auto_dispatch' | 'manual_dispatch' | 'transfer' | 'reject' | 'reassign' | 'substitute';

  @IsOptional()
  @IsString()
  staffId?: string;

  @IsOptional()
  @IsString()
  providerId?: string;

  /** 派单操作对应的处理人（staff），未传时取当前处理人 */
  @IsOptional()
  @IsString()
  operatorStaffId?: string;

  /** 协办人，派单时随工单保存 */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  assistantStaffIds?: string[];

  @IsOptional()
  @IsIn([...DISPATCH_REASONS])
  reason?: 'busy' | 'beyond_skill' | 'far_away' | 'leave_substitute' | 'other';

  @IsOptional()
  @IsString()
  @MaxLength(255)
  reasonNote?: string;
}

export class AcceptTicketDto implements AcceptTicketRequest {
  @IsOptional()
  @IsString()
  appointmentAt?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class RespondTicketDto implements RespondTicketRequest {
  @IsOptional()
  @IsString()
  note?: string;
}

export class CheckinTicketDto implements CheckinRequest {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  location?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photos?: string[];

  /** 签到定位距离（米） */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  distanceMeters?: number;

  /** 定位异常标记，缺省视为正常 */
  @IsOptional()
  @IsIn([...LOCATION_ABNORMALS])
  locationAbnormal?: 'normal' | 'out_of_range' | 'no_location';
}

export class CheckoutTicketDto implements CheckoutRequest {
  @IsIn([...CHECKOUT_TYPES])
  checkoutType!: 'finish' | 'leave';

  @IsOptional()
  @IsNumber()
  @Min(0)
  workMinutes?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photos?: string[];

  @IsOptional()
  @IsString()
  note?: string;
}

export class SurveySubmitDto implements SurveySubmitRequest {
  @IsIn([...SURVEY_CONCLUSIONS])
  conclusion!: 'constructible' | 'conditional' | 'non_constructible';

  @IsString()
  @IsNotEmpty({ message: '勘察报告不能为空' })
  surveyReport!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  quoteAmount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  difficulty?: string;

  @IsOptional()
  @IsString()
  riskNote?: string;
}

export class SurveyConfirmDto implements SurveyConfirmRequest {
  @IsBoolean()
  approve!: boolean;

  @IsOptional()
  @IsString()
  note?: string;
}

export class ProcedureSubmitDto implements ProcedureSubmitRequest {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  procedureName?: string;

  @IsString()
  @IsNotEmpty({ message: '工序名称不能为空' })
  @MaxLength(100)
  actionName!: string;

  @IsIn([...ACTION_RESULTS])
  actionResult!: 'done' | 'abnormal' | 'skipped';

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photos?: string[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  workMinutes?: number;

  @IsOptional()
  @IsBoolean()
  advanceNode?: boolean;
}

export class InspectionSubmitDto implements InspectionSubmitRequest {
  @IsString()
  @IsNotEmpty({ message: '检查项不能为空' })
  @MaxLength(100)
  checkItemName!: string;

  @IsString()
  @IsNotEmpty({ message: '检查结果不能为空' })
  @MaxLength(100)
  checkItemResult!: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photos?: string[];
}

export class ProjectConfirmDto implements ProjectConfirmRequest {
  @IsString()
  @IsNotEmpty({ message: '项目名称不能为空' })
  @MaxLength(200)
  name!: string;

  @IsString()
  @IsNotEmpty({ message: '项目地址不能为空' })
  @MaxLength(255)
  address!: string;

  @IsString()
  @IsNotEmpty({ message: '省份不能为空' })
  @MaxLength(32)
  province!: string;

  @IsString()
  @IsNotEmpty({ message: '城市不能为空' })
  @MaxLength(32)
  city!: string;

  @IsString()
  @IsNotEmpty({ message: '区县不能为空' })
  @MaxLength(32)
  district!: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  managerContactId?: string;

  @IsOptional()
  @IsString()
  siteContactId?: string;
}

export class AcceptanceTicketDto implements AcceptanceRequest {
  @IsIn([...ACCEPT_MODES])
  acceptMode!: 'onsite_confirm' | 'auto_default';

  @IsOptional()
  @IsString()
  note?: string;
}

export class FaultHandleDto implements FaultHandleRequest {
  @IsIn([...FAULT_REASONS])
  faultReason!:
    | 'aging'
    | 'human_damage'
    | 'power_issue'
    | 'network_issue'
    | 'software_bug'
    | 'install_issue'
    | 'other';

  @IsString()
  @IsNotEmpty({ message: '处理方案不能为空' })
  solution!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  chargeAmount?: number;
}

export class CompleteTicketDto implements CompleteRequest {
  @IsOptional()
  @IsString()
  reportUrl?: string;

  @IsOptional()
  @IsString()
  customerSignUrl?: string;

  @IsOptional()
  @IsString()
  note?: string;
}

export class ReviewTicketDto implements ReviewRequest {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @IsBoolean()
  approve!: boolean;

  @IsOptional()
  @IsString()
  note?: string;
}

export class CancelTicketDto implements CancelTicketRequest {
  @IsString()
  @IsNotEmpty({ message: '作废原因不能为空' })
  @MaxLength(255)
  reason!: string;
}

export class UpdateTicketInfoDto implements UpdateTicketInfoRequest {
  @IsString() @IsNotEmpty() @MaxLength(200) title!: string;
  @IsString() @MaxLength(100) contactName!: string;
  @IsString() @MaxLength(100) contactPhone!: string;
  @IsString() @MaxLength(32) province!: string;
  @IsString() @MaxLength(32) city!: string;
  @IsString() @MaxLength(32) district!: string;
  @IsString() @MaxLength(255) serviceAddress!: string;
}
