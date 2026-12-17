import {
  Controller,
  Get,
  Post,
  Put,
  Query,
  ForbiddenException,
  Body,
  Req,
} from '@nestjs/common';
import { NeedLogin, CanRole } from '@lark-apaas/fullstack-nestjs-core';
import { SubsystemCatalogService } from '../../../../service-center/subsystem-catalog.service';
import { ListQueryDto } from '../../../../service-center/service-center.dto';
import { SubsystemCreateService } from '../../../../service-center/subsystem-create.service';
import type { Request } from 'express';

@Controller(['api/delivery-migrated/subsystem-management', 'openapi/employee/delivery-migrated/subsystem-management'])
@NeedLogin()
export class SubsystemController {
  constructor(private readonly catalog: SubsystemCatalogService, private readonly creation: SubsystemCreateService) {}
  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Get()
  list(@Query() query: ListQueryDto) {
    return this.catalog.list({ ...query, demo: false });
  }
  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Get('options')
  options(@Query() query: ListQueryDto) {
    return this.creation.options(query);
  }
  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Post()
  create(@Req() request: Request, @Body() body: unknown) {
    return this.creation.create(body, request.userContext.userId);
  }
  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Post('history/reservations')
  reserveHistorical(@Req() request: Request, @Body() body: unknown) {
    return this.creation.reserveHistorical(body, request.userContext.userId);
  }
  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Put(':id')
  update(): never {
    throw new ForbiddenException('子系统档案目前仅支持只读查看');
  }
}
