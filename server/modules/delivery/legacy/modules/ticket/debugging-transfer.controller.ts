import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { DebuggingTransferService } from './debugging-transfer.service';

const isManager = (req: Request) => !!req.userContext.roles?.some(role => ['aiservice_admin', 'delivery_manager'].includes(role));

@Controller(['api/delivery-migrated/debugging/tickets/:id', 'openapi/employee/delivery-migrated/debugging/tickets/:id'])
@NeedLogin()
export class DebuggingTransferController {
  constructor(private readonly service: DebuggingTransferService) {}

  @Get('transfer')
  get(@Param('id') id: string, @Req() req: Request) {
    return this.service.get(id, req.userContext.userId, isManager(req));
  }

  @Post('transfer/internal')
  internal(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    return this.service.internal(id, body, req.userContext.userId, isManager(req));
  }

  @Post('transfer/external')
  external(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    return this.service.requestExternal(id, body, req.userContext.userId, isManager(req));
  }

  @Get('transfer/external/:requestId')
  externalInfo(@Param('id') id: string, @Param('requestId') requestId: string, @Req() req: Request) {
    return this.service.externalInfo(id, requestId, req.userContext.userId);
  }

  @Get('transfer/external/:requestId/details')
  externalDetails(@Param('id') id: string, @Param('requestId') requestId: string, @Req() req: Request) {
    return this.service.externalDetails(id, requestId, req.userContext.userId);
  }

  @Post('transfer/external/:requestId')
  externalComplete(@Param('id') id: string, @Param('requestId') requestId: string, @Body() body: unknown, @Req() req: Request) {
    return this.service.completeExternal(id, requestId, body, req.userContext.userId);
  }
}
