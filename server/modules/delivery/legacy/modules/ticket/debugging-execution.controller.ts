import { Body, Controller, ForbiddenException, Get, Inject, Post, Put, Param, Req } from '@nestjs/common';
import { DRIZZLE_DATABASE, NeedLogin, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { DebuggingExecutionService } from './debugging-execution.service';
import { isExternalDebugTicketById } from './external-debug-ticket';
import { DeliveryPermissionService } from '../settings/delivery-permission.service';
import { CustomerEvaluationAuthService } from './customer-evaluation-auth.service';
const MANAGER_ROLES = ['aiservice_admin', 'delivery_manager'];
@Controller(['api/delivery-migrated/debugging', 'openapi/employee/delivery-migrated/debugging']) @NeedLogin()
export class DebuggingExecutionController {
 constructor(private readonly service: DebuggingExecutionService, private readonly permission: DeliveryPermissionService, @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}
 private async permissionsFor(req: Request): Promise<Set<string>> {
  const staffId = await this.permission.resolveStaffIdByUserId(req.userContext.userId);
  return this.permission.permissionsForStaff(staffId, req.userContext.roles);
 }
 private async isManager(id: string, req: Request): Promise<boolean> {
  if (req.userContext.roles?.some(role => MANAGER_ROLES.includes(role))) return true;
  const perms = await this.permissionsFor(req);
  if (perms.has('delivery_debugging:execute_any')) return true;
  if (perms.has('delivery_debugging:external_execute')) {
   return isExternalDebugTicketById(this.db, id);
  }
  return false;
 }
 private async requireManager(id: string, req: Request): Promise<void> {
  if (!(await this.isManager(id, req))) throw new ForbiddenException('仅管理员或具备调试代办权限的人员可办理');
 }
 private async canReview(id: string, req: Request): Promise<boolean> {
  if (req.userContext.roles?.some(role => MANAGER_ROLES.includes(role))) return true;
  const perms = await this.permissionsFor(req);
  if (perms.has('delivery_debugging:external_review')) {
   return isExternalDebugTicketById(this.db, id);
  }
  return false;
 }
 private async requireReviewer(id: string, req: Request): Promise<void> {
  if (!(await this.canReview(id, req))) throw new ForbiddenException('仅管理员或具备调试审核权限的人员可审核本工单');
 }
 @Get('tickets/:id/assist-work-hours') async assistWork(@Param('id')id:string,@Req()req:Request){return this.service.assistWork(id,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id/assist-work-hours') async submitAssistWork(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.submitAssistWork(id,body,req.userContext.userId,await this.isManager(id,req));}
 @Get('tickets/:id') async get(@Param('id')id:string,@Req()req:Request){return this.service.get(id,req.userContext.userId,await this.isManager(id,req));}
 @Get('tickets/:id/project-devices') async projectDevices(@Param('id')id:string,@Req()req:Request){return this.service.projectDevices(id,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id/project-devices') async bindProjectDevice(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.bindProjectDevice(id,body,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id/project-devices/:deviceId/unbind') async unbindProjectDevice(@Param('id')id:string,@Param('deviceId')deviceId:string,@Req()req:Request){return this.service.unbindProjectDevice(id,deviceId,req.userContext.userId,await this.isManager(id,req));}
 @Get('tickets/:id/review') reviewInfo(@Param('id')id:string,@Req()req:Request){return this.service.reviewInfo(id,req.userContext.userId,req.userContext.roles);}
 @Get('tickets/:id/review-execution') async reviewExecution(@Param('id')id:string,@Req()req:Request){return (await this.service.reviewInfo(id,req.userContext.userId,req.userContext.roles)).execution;}
 @Put('tickets/:id/operator-info') async saveOperatorInfo(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.saveOperatorInfo(id,body,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id/review') async review(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){await this.requireReviewer(id,req);return this.service.review(id,body,req.userContext.userId,req.userContext.roles);}
 @Get('tickets/:id/assist-debug') async assistInfo(@Param('id')id:string,@Req()req:Request){return this.service.assistInfo(id,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id/assist-dispatch') async triggerAssistDispatch(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.triggerAssistDispatch(id,body,req.userContext.userId,await this.isManager(id,req));}
 @Get('tickets/:id/assist-dispatch/:requestId') async assistDispatchInfo(@Param('id')id:string,@Param('requestId')requestId:string,@Req()req:Request){return this.service.assistDispatchInfo(id,requestId,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id/assist-debug') async assist(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.assist(id,body,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id/makeup') async makeup(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.visitRecord(id,'makeup',body,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id/assist-hours') async hours(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.visitRecord(id,'assistHours',body,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id/reassign-notify') async reassignNotify(@Param('id')id:string,@Req()req:Request){return this.service.reassignNotify(id,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id') async command(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.command(id,body,req.userContext.userId,await this.isManager(id,req),await this.canReview(id,req));}
 @Get('manager/tickets/:id') async manager(@Param('id')id:string,@Req()req:Request){await this.requireManager(id,req);return this.service.get(id,req.userContext.userId,true);}
 @Post('manager/tickets/:id/review') async managerReview(@Param('id')id:string,@Body()body:{revision:number;approve:boolean;note:string},@Req()req:Request){await this.requireReviewer(id,req);return this.service.command(id,{...body,action:'review'},req.userContext.userId,true,true);}
}

@Controller(['api/delivery-migrated/debugging', 'openapi/employee/delivery-migrated/debugging', 'api/employee-auth/customer-eval/debugging', 'openapi/employee/auth/customer-eval/debugging'])
export class DebuggingCustomerController {
 constructor(private readonly service: DebuggingExecutionService, private readonly auth: CustomerEvaluationAuthService) {}
 private proofPhone(req: Request, id: string, token: string): string {
  if (!req.path?.includes('/customer-eval/')) return '';
  return this.auth.verify(req.query.auth, 'debugging', id, token);
 }
 @Get('customer/:id/:token/submitted') async submitted(@Param('id')id:string,@Param('token')token:string){return this.service.submittedCustomerView(id,token);}
 @Get('customer/:id/:token') async customer(@Param('id')id:string,@Param('token')token:string,@Req()req:Request){this.proofPhone(req,id,token);return this.service.customerView(id,token);}
 @Post('customer/:id/:token') async confirm(@Param('id')id:string,@Param('token')token:string,@Body()body:unknown,@Req()req:Request){
  const phone=this.proofPhone(req,id,token);
  const context=(req as Request & {userContext?:{userId?:string;userName?:string;extraInfo?:Record<string,unknown>}}).userContext;
  const extra=context?.extraInfo??{};
  const rawContext=context as unknown as Record<string,unknown>|undefined;
  const text=(value:unknown)=>typeof value==='string'?value.trim():'';
  const identity={userId:phone||text(context?.userId)||undefined,submitterAccount:phone||text(context?.userName)||text(extra.accountName)||text(extra.nickname)||text(extra.wechatId)||text(extra.wechatOpenId)||text(extra.wecomId)||text(extra.wecomUserId)||text(context?.userId),submitterPhone:phone||text(rawContext?.phone)||text(rawContext?.mobile)||text(extra.phone)||text(extra.mobile)||text(extra.mobilePhone)||text(extra.phoneNumber)||text(extra.wechatPhone)||text(extra.wecomPhone),submitterLoginProvider:phone?'手机号验证码登录':text(extra.loginProvider)||text(extra.authProvider)||text(extra.platform)||text(extra.loginType)||(text(extra.wecomUserId)||text(extra.enterpriseWechatId)||text(extra.wecomId)?'wecom':(text(extra.wechatOpenId)||text(extra.wechatId)||text(extra.openId)?'wechat':''))};
  return this.service.confirmCustomer(id,token,body,identity);
 }
}
