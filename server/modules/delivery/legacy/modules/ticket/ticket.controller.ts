import { Controller, Get, Header, Param, Query,Req,ForbiddenException } from '@nestjs/common';

import type {
  MyCreatedTicketsResponse,
  PageResponse,
  TicketDetail,
  TicketItem,
  WorkbenchStats,
} from '@shared/delivery-source/api.interface';
import type {
  TicketLicenseApplicationList,
  TicketLicenseApplicationProgress,
} from '@shared/delivery-source/license.interface';
import { NeedLogin,CanRole } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { TicketListQueryDto } from './ticket.dto';
import { DeliveryPermissionService } from '../settings/delivery-permission.service';
import { TicketService } from './ticket.service';
import type { DeliveryTicketAccess } from './ticket.service';

/** 工单读取接口：列表、工作台、详情（写接口见 TicketFlowController） */
@Controller(['api/delivery-migrated/tickets', 'openapi/employee/delivery-migrated/tickets'])
@NeedLogin()
export class TicketController {
  constructor(
    private readonly ticketService: TicketService,
    private readonly permission: DeliveryPermissionService,
  ) {}

  private async access(req: Request): Promise<DeliveryTicketAccess> {
    const manager = !!req.userContext.roles?.some(role =>
      ['aiservice_admin', 'delivery_manager'].includes(role),
    );
    if (manager) {
      return { all: true, construction: true, debugging: true, externalDebugging: true };
    }
    const staffId = await this.permission.resolveStaffIdByUserId(req.userContext.userId);
    const permissions = await this.permission.permissionsForStaff(staffId, req.userContext.roles);
    return {
      all: false,
      construction: permissions.has('delivery_construction:view_all'),
      debugging: permissions.has('delivery_debugging:view_all'),
      externalDebugging: permissions.has('delivery_debugging:external_view'),
    };
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  listTickets(
    @Query() query: TicketListQueryDto, @Req() req:Request,
  ): Promise<PageResponse<TicketItem>> {
    return this.listTicketsWithAccess(query, req);
  }

  private async listTicketsWithAccess(
    query: TicketListQueryDto,
    req: Request,
  ): Promise<PageResponse<TicketItem>> {
    const access = await this.access(req);
    if (!access.all && !access.construction && !access.debugging && !access.externalDebugging) {
      throw new ForbiddenException('当前角色没有可查看的交付工单范围');
    }
    return this.ticketService.listTickets(query, access);
  }

  @Get('workbench/stats')
  @CanRole(['aiservice_admin','delivery_manager'])
  getWorkbenchStats(): Promise<WorkbenchStats> {
    return this.ticketService.getWorkbenchStats();
  }

  /** 我的工单：仅返回当前登录用户创建的工单，不依赖交付角色查看范围。 */
  @Get('mine')
  @Header('Cache-Control', 'private, no-store')
  listMyTickets(
    @Query() query: TicketListQueryDto,
    @Req() req: Request,
  ): Promise<MyCreatedTicketsResponse> {
    return this.ticketService.listMyCreatedTickets(req.userContext.userId, query);
  }

  private async assertCanRead(id: string, req: Request): Promise<void> {
    const access = await this.access(req);
    if (!await this.ticketService.canReadTicket(id, access, req.userContext.userId)) {
      throw new ForbiddenException('当前角色没有查看此交付工单的权限');
    }
  }

  @Get(':id/license-applications')
  @Header('Cache-Control', 'private, no-store')
  async listLicenseApplications(
    @Param('id') id: string,
    @Req() req: Request,
  ): Promise<TicketLicenseApplicationList> {
    await this.assertCanRead(id, req);
    return { items: await this.ticketService.listTicketLicenseApplications(id) };
  }

  @Get(':id/license-applications/:applyId/progress')
  @Header('Cache-Control', 'private, no-store')
  async licenseApplicationProgress(
    @Param('id') id: string,
    @Param('applyId') applyId: string,
    @Req() req: Request,
  ): Promise<TicketLicenseApplicationProgress> {
    await this.assertCanRead(id, req);
    return this.ticketService.getTicketLicenseApplicationProgress(id, applyId);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  async getTicket(@Param('id') id: string,@Req() req:Request): Promise<TicketDetail> {
    await this.assertCanRead(id, req);
    return this.ticketService.getTicketDetail(id);
  }
}
