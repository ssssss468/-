import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ACTIVE_STATUSES,
  ADMISSION_STATUSES,
  BUSY_STATUSES,
  CONTRACT_STATUSES,
  CUSTOMER_NATURES,
  CUSTOMER_TYPES,
  DEBUG_MODES,
  DEVICE_STATUSES,
  DOC_TYPES,
  PROVIDER_RATINGS,
  PROVIDER_TYPES,
  STAFF_TYPES,
  WARRANTY_START_RULES,
} from '@shared/delivery-source/api.interface';
import type {
  SaveContactRequest,
  SaveContractRequest,
  SaveCustomerRequest,
  SaveDeviceRequest,
  SaveGridRequest,
  SaveProviderRequest,
  SaveStaffRequest,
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

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** 档案列表通用查询参数 */
export class ArchiveQueryDto {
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
  keyword?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  status?: string;
}

/** 合同列表额外支持单据类型筛选 */
export class ContractQueryDto extends ArchiveQueryDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  docType?: string;
}

/** 启停用（通用档案） */
export class ArchiveStatusDto {
  @IsIn(ACTIVE_STATUSES)
  status!: 'active' | 'disabled';
}

/** 设备状态变更 */
export class DeviceStatusDto {
  @IsIn(DEVICE_STATUSES)
  status!: 'in_use' | 'disabled' | 'repairing' | 'scrapped';
}

export class SaveCustomerDto implements SaveCustomerRequest {
  @IsString()
  @IsNotEmpty({ message: '客户名称不能为空' })
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsIn(CUSTOMER_NATURES)
  nature?: 'direct_sales' | 'dealer' | 'property_management' | 'government' | 'other';

  @IsOptional()
  @IsIn(CUSTOMER_TYPES)
  customerType?: 'end_customer' | 'channel';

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
  dealerRoles?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  crmCustomerId?: string;

  @IsOptional()
  @IsIn(ACTIVE_STATUSES)
  status?: 'active' | 'disabled';

  @IsOptional()
  @IsString()
  @MaxLength(255)
  remark?: string;
}

export class SaveContactDto implements SaveContactRequest {
  @IsString()
  @IsNotEmpty({ message: '联系人姓名不能为空' })
  @MaxLength(100)
  name!: string;

  @IsString()
  @Matches(/^1[3-9]\d{9}$/, { message: '请输入正确的手机号' })
  phone!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  projectIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(255)
  role?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  businessRoles?: string;

  @IsOptional()
  @IsBoolean()
  isSystemUser?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  systemAccount?: string;

  @IsOptional()
  @IsIn(ACTIVE_STATUSES)
  status?: 'active' | 'disabled';
}

export class SaveContractDto implements SaveContractRequest {
  @IsString()
  @IsNotEmpty({ message: '单据标题不能为空' })
  @MaxLength(200)
  title!: string;

  @IsIn(DOC_TYPES)
  docType!: 'opportunity' | 'sales_contract' | 'service_contract' | 'maintenance_contract';

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  customerId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  projectId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  projectLocation?: string;

  @IsOptional()
  @IsBoolean()
  needSiteVisit?: boolean;

  @IsOptional()
  @Transform(({ value }) => normalizeDebugMode(value) ?? value)
  @IsIn(DEBUG_MODES)
  debugMode?: 'onsite' | 'none';

  @IsOptional()
  @IsBoolean()
  needConstruction?: boolean;

  @IsOptional()
  @IsIn(WARRANTY_START_RULES)
  warrantyStartRule?: 'after_delivery' | 'after_commissioning' | 'after_acceptance';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(600)
  warrantyMonths?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount?: number;

  @IsOptional()
  @IsIn(CONTRACT_STATUSES)
  status?: 'draft' | 'effective' | 'executing' | 'completed' | 'voided';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  orderNo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  crmDocId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  remark?: string;
}

export class SaveDeviceDto implements SaveDeviceRequest {
  @IsString()
  @IsNotEmpty({ message: '设备 SN 不能为空' })
  @MaxLength(64)
  sn!: string;

  @IsString()
  @IsNotEmpty({ message: '设备名称不能为空' })
  @MaxLength(200)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  model?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  projectId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  contractId?: string;

  @IsOptional()
  @IsIn(DEVICE_STATUSES)
  status?: 'in_use' | 'disabled' | 'repairing' | 'scrapped';

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DATE_PATTERN, { message: '质保开始日期格式应为 YYYY-MM-DD' })
  warrantyStart?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DATE_PATTERN, { message: '质保结束日期格式应为 YYYY-MM-DD' })
  warrantyEnd?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DATE_PATTERN, { message: '维保结束日期格式应为 YYYY-MM-DD' })
  maintenanceEnd?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @Matches(DATE_PATTERN, { message: '安装日期格式应为 YYYY-MM-DD' })
  installedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  partsBom?: string;
}

export class SaveGridDto implements SaveGridRequest {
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
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  staffId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  backupStaffId?: string;

  @IsOptional()
  @IsBoolean()
  isHq?: boolean;

  @IsOptional()
  @IsIn(ACTIVE_STATUSES)
  status?: 'active' | 'disabled';
}

export class SaveStaffDto implements SaveStaffRequest {
  @IsString()
  @IsNotEmpty({ message: '姓名不能为空' })
  @MaxLength(100)
  name!: string;

  @IsString()
  @Matches(/^1[3-9]\d{9}$/, { message: '请输入正确的手机号' })
  phone!: string;

  @IsIn(STAFF_TYPES)
  staffType!:
    | 'internal_service'
    | 'internal_engineer'
    | 'grid_staff'
    | 'hq_dispatcher'
    | 'construction_manager'
    | 'provider_dispatcher'
    | 'provider_engineer'
    | 'dealer_service';

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  providerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  department?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  gridId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  skills?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  productCategories?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  serviceRegion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  commonLocation?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  score?: number;

  @IsOptional()
  @IsIn(BUSY_STATUSES)
  busyStatus?: 'idle' | 'busy' | 'on_leave';

  @IsOptional()
  @IsIn(ACTIVE_STATUSES)
  status?: 'active' | 'disabled';
}

export class SaveProviderDto implements SaveProviderRequest {
  @IsString()
  @IsNotEmpty({ message: '服务商名称不能为空' })
  @MaxLength(200)
  name!: string;

  @IsIn(PROVIDER_TYPES)
  providerType!: 'construction_unit' | 'dealer_service' | 'outlet';

  @IsOptional()
  @IsIn(ADMISSION_STATUSES)
  admissionStatus?: 'pending' | 'approved' | 'suspended' | 'eliminated';

  @IsOptional()
  @IsString()
  qualificationUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  constructionTypes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  serviceRegion?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  gridIds?: string[];

  @IsOptional()
  @IsString()
  settlementAccount?: string;

  @IsOptional()
  @IsString()
  invoiceInfo?: string;

  @IsOptional()
  @IsIn(PROVIDER_RATINGS)
  rating?: 'S' | 'A' | 'B' | 'C';

  @IsOptional()
  @IsIn(ACTIVE_STATUSES)
  status?: 'active' | 'disabled';
}
