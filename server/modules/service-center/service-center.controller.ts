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
import {
  isEntityKey,
  PROJECT_RESOURCE_KEYS,
  type EntityKey,
  type ProjectResourceKey,
} from '../../../shared/api.interface';
import { ProjectResourcesService } from './project-resources.service';
import { ServiceCenterService } from './service-center.service';
import {
  HandoverDto,
  ListQueryDto,
  ResponsibilityQueryDto,
  SaveRecordDto,
} from './service-center.dto';
import { ResponsibilityLedgerService } from './responsibility-ledger.service';
const entity = (key: string): EntityKey => {
  if (!isEntityKey(key)) throw new BadRequestException('资料类型不存在');
  return key;
};
@Controller('api/service-center')
@NeedLogin()
export class ServiceCenterController {
  constructor(
    private readonly service: ServiceCenterService,
    private readonly resources: ProjectResourcesService,
    private readonly ledger: ResponsibilityLedgerService,
  ) {}
  @Get('metadata') metadata() {
    return this.service.metadata();
  }
  @Get('responsibilities') responsibilities(
    @Query() query: ResponsibilityQueryDto,
  ) {
    return this.ledger.list(query);
  }
  @Get('projects/:id/resources/:kind') projectResources(
    @Param('id') id: string,
    @Param('kind') kind: string,
    @Query() query: ListQueryDto,
  ) {
    if (!(PROJECT_RESOURCE_KEYS as readonly string[]).includes(kind))
      throw new BadRequestException('项目资料类型不存在');
    return this.resources.read(id, kind as ProjectResourceKey, query);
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
