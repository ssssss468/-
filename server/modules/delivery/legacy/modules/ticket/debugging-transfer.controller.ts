import { Body, Controller, Get, Inject, Param, Post, Req } from '@nestjs/common';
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
    if (req.userContext.roles?.some(role => MANAGER_ROLES.includes(role))) return true;
    const staffId = await this.permission.resolveStaffIdByUserId(req.userContext.userId);
    if (!staffId) return false;
    if (await this.permission.staffType(staffId) === 'provider_engineer') return false;
    const rows = await this.db
      .select({ handlerStaffId: ticket.handlerStaffId, deliveryFields: ticket.deliveryFields })
      .from(ticket)
      .where(eq(ticket.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) return false;
    const values = readDeliveryFieldValues(row.deliveryFields ?? {});
    const internalActor = (await this.permission.staffType(staffId)) !== 'provider_engineer';
    if (
      internalActor &&
      values.projectManagerStaffId === staffId &&
      await isExternalDebugTicketById(this.db, id)
    ) return false;
    const perms = await this.permission.permissionsForStaff(staffId, req.userContext.roles);
    if (perms.has('delivery_debugging:transfer')) return true;
    if (perms.has('delivery_debugging:external_transfer')) {
      if (await isExternalDebugTicketById(this.db, id)) return true;
    }
    return (
      internalActor && (
        row.handlerStaffId === staffId ||
        values.debugStaffId === staffId ||
        values.assistDebugStaffId === staffId ||
        values.projectManagerStaffId === staffId
      )
    );
  }

  @Get('briefing')
  async briefing(@Param('id') id: string, @Req() req: Request) {
    return this.service.briefingInfo(id, req.userContext.userId, await this.isManager(id, req));
  }

  @Post('briefing')
  async saveBriefing(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    return this.service.saveBriefing(id, body, req.userContext.userId, await this.isManager(id, req));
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
    return this.service.externalInfo(id, requestId, req.userContext.userId, await this.isManager(id, req));
  }

  @Get('transfer/external/:requestId/details')
  async externalDetails(@Param('id') id: string, @Param('requestId') requestId: string, @Req() req: Request) {
    return this.service.externalDetails(id, requestId, req.userContext.userId, await this.isManager(id, req));
  }

  @Post('transfer/external/:requestId')
  async externalComplete(@Param('id') id: string, @Param('requestId') requestId: string, @Body() body: unknown, @Req() req: Request) {
    return this.service.completeExternal(id, requestId, body, req.userContext.userId, await this.isManager(id, req));
  }
}
