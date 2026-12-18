import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { DebuggingTransferService } from './debugging-transfer.service';
import { DeliveryPermissionService } from '../settings/delivery-permission.service';

const MANAGER_ROLES = ['aiservice_admin', 'delivery_manager'];

@Controller(['api/delivery-migrated/debugging/tickets/:id', 'openapi/employee/delivery-migrated/debugging/tickets/:id'])
@NeedLogin()
export class DebuggingTransferController {
  constructor(
    private readonly service: DebuggingTransferService,
    private readonly permission: DeliveryPermissionService,
  ) {}

  private async isManager(req: Request): Promise<boolean> {
    if (req.userContext.roles?.some(role => MANAGER_ROLES.includes(role))) return true;
    const staffId = await this.permission.resolveStaffIdByUserId(req.userContext.userId);
    const perms = await this.permission.permissionsForStaff(staffId, req.userContext.roles);
    return perms.has('delivery_debugging:transfer');
  }

  @Get('transfer')
  async get(@Param('id') id: string, @Req() req: Request) {
    return this.service.get(id, req.userContext.userId, await this.isManager(req));
  }

  @Post('transfer/internal')
  async internal(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    return this.service.internal(id, body, req.userContext.userId, await this.isManager(req));
  }

  @Post('transfer/external')
  async external(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    return this.service.requestExternal(id, body, req.userContext.userId, await this.isManager(req));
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
