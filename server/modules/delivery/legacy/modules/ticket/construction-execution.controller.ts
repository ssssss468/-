import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { BriefingService } from './briefing.service';
import { ConstructionExecutionService } from './construction-execution.service';
import { DeliveryPermissionService } from '../settings/delivery-permission.service';

@Controller(['api/delivery-migrated/construction', 'openapi/employee/delivery-migrated/construction'])
@NeedLogin()
export class ConstructionExecutionController {
  constructor(
    private readonly service: ConstructionExecutionService,
    private readonly briefing: BriefingService,
    private readonly permission: DeliveryPermissionService,
  ) {}

  private async permissionsFor(req: Request): Promise<Set<string>> {
    const staffId = await this.permission.resolveStaffIdByUserId(req.userContext.userId);
    return this.permission.permissionsForStaff(staffId, req.userContext.roles);
  }

  @Get('tickets/:id') async get(@Param('id') id: string,@Req()req:Request) {
    const perms = await this.permissionsFor(req);
    const canReadAny =
      perms.has('delivery_construction:view_all') ||
      perms.has('delivery_construction:execute_any') ||
      perms.has('delivery_construction:review');
    if (!canReadAny) await this.briefing.requireWorker(id, req.userContext.userId);
    const doc=await this.service.get(id);
    if (!perms.has('delivery_construction:execute_any')) {
      doc.state.briefing={appointmentAt:null,checkin:null,files:[],submittedAt:null,submittedBy:null,signature:null};
    }
    return doc;
  }
  @Get('tickets/:id/review') reviewInfo(@Param('id')id:string,@Req()req:Request){return this.service.reviewInfo(id,req.userContext.userId,req.userContext.roles);}
  @Get('tickets/:id/review-execution') async reviewExecution(@Param('id')id:string,@Req()req:Request){return (await this.service.reviewInfo(id,req.userContext.userId,req.userContext.roles)).execution;}
  @Post('tickets/:id/review') review(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.review(id,body,req.userContext.userId,req.userContext.roles);}
  @Post('tickets/:id') async command(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const perms = await this.permissionsFor(req);
    const canExecuteAny = perms.has('delivery_construction:execute_any');
    if (!canExecuteAny) await this.briefing.requireWorker(id, req.userContext.userId);
    return this.service.command(id, body, req.userContext.userId, canExecuteAny);
  }
}

// 随机验收凭据只允许读取该单据最小摘要和提交一次验收确认。
@Controller(['api/delivery-migrated/construction-customer', 'openapi/employee/delivery-migrated/construction-customer'])
export class ConstructionCustomerController {
  constructor(private readonly service: ConstructionExecutionService) {}
  @Get(':id/:token') get(@Param('id') id: string, @Param('token') token: string) {
    return this.service.customerView(id, token);
  }
  @Post(':id/:token')
  @NeedLogin()
  confirm(@Param('id') id: string, @Param('token') token: string, @Body() body: unknown) {
    return this.service.confirmCustomer(id, token, body);
  }
}
