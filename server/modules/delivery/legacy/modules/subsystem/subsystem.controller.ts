import {
  Controller,
  Get,
  Post,
  Put,
  Query,
  ForbiddenException,
} from '@nestjs/common';
import { NeedLogin, CanRole } from '@lark-apaas/fullstack-nestjs-core';
import { SubsystemCatalogService } from '../../../../service-center/subsystem-catalog.service';
import { ListQueryDto } from '../../../../service-center/service-center.dto';

@Controller(['api/delivery-migrated/subsystem-management', 'openapi/employee/delivery-migrated/subsystem-management'])
@NeedLogin()
export class SubsystemController {
  constructor(private readonly catalog: SubsystemCatalogService) {}
  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Get()
  list(@Query() query: ListQueryDto) {
    return this.catalog.list({ ...query, demo: false });
  }
  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Get('options')
  options() {
    return { projects: [], contracts: [], readOnly: true };
  }
  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Post()
  create(): never {
    throw new ForbiddenException('子系统档案目前仅支持只读查看');
  }
  @CanRole(['aiservice_admin', 'delivery_manager'])
  @Put(':id')
  update(): never {
    throw new ForbiddenException('子系统档案目前仅支持只读查看');
  }
}
