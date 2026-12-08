import { Body, Controller, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import type { ConstructionDispatchResultResponse } from '@shared/delivery-source/api.interface';
import { DeliveryFieldsService } from './delivery-fields.service';
import { ConstructionDispatchResultDto } from './delivery-fields.dto';

/** 对外接口由平台网关验证 API Key，不能作为内部人工派单入口。 */
@Controller('openapi/delivery/tickets')
export class DeliveryDispatchOpenapiController {
  constructor(private readonly fields: DeliveryFieldsService) {}

  @Post(':id/construction-dispatch-result')
  @HttpCode(200)
  receiveConstructionDispatch(@Param('id', ParseUUIDPipe) id: string,
    @Body() body: ConstructionDispatchResultDto): Promise<ConstructionDispatchResultResponse> {
    return this.fields.receiveConstructionDispatch(id, body);
  }
}
