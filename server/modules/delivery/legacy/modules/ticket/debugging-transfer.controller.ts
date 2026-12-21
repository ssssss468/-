import { deliveryActionGrants } from '@shared/delivery-source/ticket-actions';
import { Body, Controller, ForbiddenException, Get, Inject, Param, Post, Req } from '@nestjs/common';
import { DRIZZLE_DATABASE, NeedLogin, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { eq } from 'drizzle-orm';
import type { Request } from 'express';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import { ticket } from '../../database/schema';
import { DebuggingTransferService } from './debugging-transfer.service';
import { isExternalDebugTicketById } from './external-debug-ticket';
import { DeliveryPermissionService } from '../settings/delivery-permission.service';

const MANAGER_ROLES = ['aiservice_admin', 'delivery_manager'];

@Controller(['api/delivery-migrated/debugging/tickets/:id', 'openapi/employee/delivery-migrated/debugging/tickets/:id'])
@NeedLogin()
export class DebuggingTransferController {
  constructor(
    private readonly service: DebuggingTransferService,
    private readonly permission: DeliveryPermissionService,
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  private async isManager(id: string, req: Request): Promise<boolean> {
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id)).limit(1);
    if (!row) return false;
    return (await this.permission.ticketActions(row, req.userContext.userId, req.userContext.roles))
      .includes('debugging:transfer');
  }

  private async requireExternalDispatcher(req:Request){
    const actor=await this.permission.actionActor(req.userContext.userId,req.userContext.roles);
    if(!deliveryActionGrants(actor,{}).construction)throw new ForbiddenException('仅施工组或管理员可办理外部调试派单');
  }

  @Get('transfer')
  async get(@Param('id') id: string, @Req() req: Request) {
    return this.service.get(id, req.userContext.userId, await this.isManager(id, req));
  }

  @Post('transfer/internal')
  async internal(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    return this.service.internal(id, body, req.userContext.userId, await this.isManager(id, req));
  }

  @Post('transfer/external')
  async external(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    return this.service.requestExternal(id, body, req.userContext.userId, await this.isManager(id, req));
  }

  @Get('transfer/external/:requestId')
  async externalInfo(@Param('id') id: string, @Param('requestId') requestId: string, @Req() req: Request) {
    await this.requireExternalDispatcher(req);
    return this.service.externalInfo(id, requestId, req.userContext.userId);
  }

  @Get('transfer/external/:requestId/details')
  async externalDetails(@Param('id') id: string, @Param('requestId') requestId: string, @Req() req: Request) {
    await this.requireExternalDispatcher(req);
    return this.service.externalDetails(id, requestId, req.userContext.userId);
  }

  @Post('transfer/external/:requestId')
  async externalComplete(@Param('id') id: string, @Param('requestId') requestId: string, @Body() body: unknown, @Req() req: Request) {
    await this.requireExternalDispatcher(req);
    return this.service.completeExternal(id, requestId, body, req.userContext.userId);
  }
}
