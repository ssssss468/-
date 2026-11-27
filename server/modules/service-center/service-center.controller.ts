import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import { isEntityKey, type EntityKey } from '../../../shared/api.interface';
import { ServiceCenterService } from './service-center.service';
import { HandoverDto, ListQueryDto, SaveRecordDto } from './service-center.dto';
const entity = (key: string): EntityKey => {
  if (!isEntityKey(key)) throw new BadRequestException('资料类型不存在');
  return key;
};
@Controller('api/service-center')
@NeedLogin()
export class ServiceCenterController {
  constructor(private readonly service: ServiceCenterService) {}
  @Get('metadata') metadata() {
    return this.service.metadata();
  }
  @Post('projects/:id/handover') handover(
    @Param('id') id: string,
    @Body() body: HandoverDto,
  ) {
    return this.service.handover(id, body);
  }
  @Get('records/:key') list(
    @Param('key') key: string,
    @Query() query: ListQueryDto,
  ) {
    return this.service.list(entity(key), query);
  }
  @Get('records/:key/:id') get(
    @Param('key') key: string,
    @Param('id') id: string,
  ) {
    return this.service.get(entity(key), id);
  }
  @Post('records/:key') create(
    @Param('key') key: string,
    @Query() query: ListQueryDto,
    @Body() body: SaveRecordDto,
  ) {
    return this.service.save(entity(key), body, undefined, query.demo);
  }
  @Patch('records/:key/:id') update(
    @Param('key') key: string,
    @Param('id') id: string,
    @Body() body: SaveRecordDto,
  ) {
    return this.service.save(entity(key), body, id);
  }
}
