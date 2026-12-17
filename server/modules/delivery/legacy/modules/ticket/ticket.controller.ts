import { Controller, Get, Header, Param, Query,Req,ForbiddenException } from '@nestjs/common';

import type {
  PageResponse,
  TicketDetail,
  TicketItem,
  WorkbenchStats,
} from '@shared/delivery-source/api.interface';
import { NeedLogin,CanRole } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { TicketListQueryDto } from './ticket.dto';
import { TicketService } from './ticket.service';

/** 工单读取接口：列表、工作台、详情（写接口见 TicketFlowController） */
@Controller(['api/delivery-migrated/tickets', 'openapi/employee/delivery-migrated/tickets'])
@NeedLogin()
export class TicketController {
  constructor(private readonly ticketService: TicketService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  listTickets(
    @Query() query: TicketListQueryDto, @Req() req:Request,
  ): Promise<PageResponse<TicketItem>> {
    if(!req.userContext.roles?.some(r=>['aiservice_admin','delivery_manager'].includes(r)))throw new ForbiddenException('请通过我的工单查询本人任务');
    return this.ticketService.listTickets(query);
  }

  @Get('workbench/stats')
  @CanRole(['aiservice_admin','delivery_manager'])
  getWorkbenchStats(): Promise<WorkbenchStats> {
    return this.ticketService.getWorkbenchStats();
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  getTicket(@Param('id') id: string,@Req() req:Request): Promise<TicketDetail> {
    if(!req.userContext.roles?.some(r=>['aiservice_admin','delivery_manager'].includes(r)))throw new ForbiddenException('请通过我的工单查看本人任务');
    return this.ticketService.getTicketDetail(id);
  }
}
