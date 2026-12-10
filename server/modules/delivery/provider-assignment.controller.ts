import { Controller, Get, Post, Param, Req, Body, Query } from '@nestjs/common';
import { NeedLogin, CanRole } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { ProviderAssignmentService } from './provider-assignment.service';
@Controller('api/delivery-migrated/provider-assignment')
@NeedLogin()
export class ProviderAssignmentController {
  constructor(private readonly service: ProviderAssignmentService) {}
  @Get(':id') get(@Param('id') id: string, @Req() r: Request) {
    return this.service.get(id, r.userContext.userId, r.userContext.roles ?? []);
  }
  @Get(':id/people') people(
    @Param('id') id: string,
    @Query('keyword') q = '',
    @Query('page') p = '1',
    @Req() r: Request,
  ) {
    return this.service.people(id, r.userContext.userId, r.userContext.roles ?? [], q, Number(p));
  }
  @Get(':id/details') details(@Param('id') id: string, @Req() r: Request) {
    return this.service.details(id, r.userContext.userId, r.userContext.roles ?? []);
  }
  @Post(':id/complete') complete(@Param('id') id: string, @Body() b: unknown, @Req() r: Request) {
    return this.service.complete(id, b, r.userContext.userId);
  }
  @Post(':id/notify') @CanRole(['aiservice_admin']) notify(
    @Param('id') id: string,
    @Req() r: Request,
  ) {
    return this.service.notify(id, r.userContext.userId);
  }
}
