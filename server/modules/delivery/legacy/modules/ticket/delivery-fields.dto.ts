import { IsIn, IsInt, IsObject, IsOptional, IsUUID, Min } from 'class-validator';
import type {
  ContractDeliverySource,
  ConstructionDispatchResultRequest,
  DeliveryFieldValues,
  SaveDeliveryFieldsRequest,
} from '@shared/delivery-source/api.interface';

export class SaveDeliveryFieldsDto implements SaveDeliveryFieldsRequest {
  @IsOptional() @IsIn(['map', 'text']) addressSource?: 'map' | 'text';
  @IsInt()
  @Min(0)
  revision!: number;

  @IsObject()
  values!: DeliveryFieldValues;
}

export class SaveContractDeliverySourceDto {
  @IsObject()
  source!: ContractDeliverySource;
}

export class ConstructionDispatchResultDto implements ConstructionDispatchResultRequest {
  @IsUUID() constructionStaffId!: string;
  @IsInt() @Min(0) revision!: number;
}
