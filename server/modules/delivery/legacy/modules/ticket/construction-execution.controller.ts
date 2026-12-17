import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { BriefingService } from './briefing.service';
import { ConstructionExecutionService } from './construction-execution.service';

@Controller(['api/delivery-migrated/construction', 'openapi/employee/delivery-migrated/construction'])
@NeedLogin()
export class ConstructionExecutionController {
  constructor(private readonly service: ConstructionExecutionService,private readonly briefing:BriefingService) {}
  @Get('tickets/:id') async get(@Param('id') id: string,@Req()req:Request) {
    if(!req.userContext.roles?.some(r=>['aiservice_admin','delivery_manager'].includes(r)))await this.briefing.requireWorker(id,req.userContext.userId);
    const doc=await this.service.get(id);
    if(!req.userContext.roles?.some(r=>['aiservice_admin','delivery_manager'].includes(r)))doc.state.briefing={appointmentAt:null,checkin:null,files:[],submittedAt:null,submittedBy:null,signature:null};
    return doc;
  }
  @Get('tickets/:id/review') reviewInfo(@Param('id')id:string,@Req()req:Request){return this.service.reviewInfo(id,req.userContext.userId);}
  @Get('tickets/:id/review-execution') async reviewExecution(@Param('id')id:string,@Req()req:Request){return (await this.service.reviewInfo(id,req.userContext.userId)).execution;}
  @Post('tickets/:id/review') review(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.review(id,body,req.userContext.userId);}
  @Post('tickets/:id') command(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    return this.service.command(id, body, req.userContext.userId);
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
