import { IsInt, IsObject, IsUUID, Min } from 'class-validator';
import type {
  ContractDeliverySource,
  ConstructionDispatchResultRequest,
  DeliveryFieldValues,
  SaveDeliveryFieldsRequest,
} from '@shared/delivery-source/api.interface';

export class SaveDeliveryFieldsDto implements SaveDeliveryFieldsRequest {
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
