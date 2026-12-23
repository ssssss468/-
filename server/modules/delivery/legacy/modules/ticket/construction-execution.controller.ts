import { Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { BriefingService } from './briefing.service';
import { ConstructionExecutionService } from './construction-execution.service';
import { DeliveryPermissionService } from '../settings/delivery-permission.service';
import { CustomerEvaluationAuthService } from './customer-evaluation-auth.service';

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
@Controller(['api/delivery-migrated/construction-customer', 'openapi/employee/delivery-migrated/construction-customer', 'api/employee-auth/customer-eval/construction', 'openapi/employee/auth/customer-eval/construction'])
export class ConstructionCustomerController {
  constructor(
    private readonly service: ConstructionExecutionService,
    private readonly auth: CustomerEvaluationAuthService,
  ) {}
  private proofPhone(req: Request, id: string, token: string): string {
    if (!req.path?.includes('/customer-eval/')) return '';
    return this.auth.verify(req.query.auth, 'construction', id, token);
  }
  @Get(':id/:token/submitted') async submitted(@Param('id') id: string, @Param('token') token: string) {
    return this.service.submittedCustomerView(id, token);
  }
  @Get(':id/:token') async get(@Param('id') id: string, @Param('token') token: string, @Req() req: Request) {
    this.proofPhone(req, id, token);
    return this.service.customerView(id, token);
  }
  @Post(':id/:token')
  async confirm(@Param('id') id: string, @Param('token') token: string, @Body() body: unknown, @Req() req: Request) {
    const phone = this.proofPhone(req, id, token);
    const context = (req as Request & { userContext?: { userId?: string; userName?: string; extraInfo?: Record<string, unknown> } }).userContext;
    const extra = context?.extraInfo ?? {};
    const rawContext = context as unknown as Record<string, unknown> | undefined;
    const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
    const identity = {
      submitterAccount: phone || text(context?.userName) || text(extra.accountName) || text(extra.nickname) || text(extra.wechatId) || text(extra.wechatOpenId) || text(extra.wecomId) || text(extra.wecomUserId) || text(context?.userId),
      submitterPhone: phone || text(rawContext?.phone) || text(rawContext?.mobile) || text(extra.phone) || text(extra.mobile) || text(extra.mobilePhone) || text(extra.phoneNumber) || text(extra.wechatPhone) || text(extra.wecomPhone),
      submitterLoginProvider: phone ? '手机号验证码登录' : text(extra.loginProvider) || text(extra.authProvider) || text(extra.platform) || text(extra.loginType) ||
        (text(extra.wecomUserId) || text(extra.enterpriseWeChatId) || text(extra.wecomId) ? 'wecom' :
          (text(extra.wechatOpenId) || text(extra.wechatId) || text(extra.openId) ? 'wechat' : '')),
    };
    return this.service.confirmCustomer(id, token, body, identity);
  }
}
