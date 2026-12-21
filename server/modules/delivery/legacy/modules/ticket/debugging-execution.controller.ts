import { deliveryActionGrants } from '@shared/delivery-source/ticket-actions';
import { Body, Controller, ForbiddenException, Get, Inject, Post, Put, Param, Req } from '@nestjs/common';
import { DRIZZLE_DATABASE, NeedLogin, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { DebuggingExecutionService } from './debugging-execution.service';
import { ticket } from '../../database/schema';
import { eq } from 'drizzle-orm';
import { isExternalDebugTicketById } from './external-debug-ticket';
import { DeliveryPermissionService } from '../settings/delivery-permission.service';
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
  const actor=await this.permission.actionActor(req.userContext.userId,req.userContext.roles);
  return deliveryActionGrants(actor,{}).externalReview && await isExternalDebugTicketById(this.db,id);
 }
 private async requireReviewer(id: string, req: Request): Promise<void> {
  if (!(await this.canReview(id, req))) throw new ForbiddenException('仅管理员或具备调试审核权限的人员可审核本工单');
 }
 private async transferAllowed(id:string,req:Request):Promise<boolean>{
  const [row]=await this.db.select().from(ticket).where(eq(ticket.id,id)).limit(1);
  return !!row&&(await this.permission.ticketActions(row,req.userContext.userId,req.userContext.roles)).includes('debugging:transfer');
 }
 private async requireTransfer(id:string,req:Request){
  if(!await this.transferAllowed(id,req))throw new ForbiddenException('无权指派或转派调试人员');
 }
 @Get('tickets/:id/assist-work-hours') assistWork(@Param('id')id:string,@Req()req:Request){return this.service.assistWork(id,req.userContext.userId);}
 @Post('tickets/:id/assist-work-hours') submitAssistWork(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.submitAssistWork(id,body,req.userContext.userId);}
 @Get('tickets/:id') async get(@Param('id')id:string,@Req()req:Request){return this.service.get(id,req.userContext.userId,await this.isManager(id,req));}
 @Get('tickets/:id/review') reviewInfo(@Param('id')id:string,@Req()req:Request){return this.service.reviewInfo(id,req.userContext.userId,req.userContext.roles);}
 @Get('tickets/:id/review-execution') async reviewExecution(@Param('id')id:string,@Req()req:Request){return (await this.service.reviewInfo(id,req.userContext.userId,req.userContext.roles)).execution;}
 @Put('tickets/:id/operator-info') saveOperatorInfo(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.saveOperatorInfo(id,body,req.userContext.userId);}
 @Post('tickets/:id/review') async review(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){await this.requireReviewer(id,req);return this.service.review(id,body,req.userContext.userId,req.userContext.roles);}
 @Get('tickets/:id/assist-debug') async assistInfo(@Param('id')id:string,@Req()req:Request){const doc=await this.service.assistInfo(id,req.userContext.userId,await this.isManager(id,req));if(!await this.transferAllowed(id,req))return {...doc,canAssist:false,options:[]};return doc;}
 @Post('tickets/:id/assist-dispatch') async triggerAssistDispatch(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.triggerAssistDispatch(id,body,req.userContext.userId,await this.isManager(id,req));}
 @Get('tickets/:id/assist-dispatch/:requestId') async assistDispatchInfo(@Param('id')id:string,@Param('requestId')requestId:string,@Req()req:Request){return this.service.assistDispatchInfo(id,requestId,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id/assist-debug') async assist(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){await this.requireTransfer(id,req);return this.service.assist(id,body,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id/makeup') makeup(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.visitRecord(id,'makeup',body,req.userContext.userId);}
 @Post('tickets/:id/assist-hours') hours(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.visitRecord(id,'assistHours',body,req.userContext.userId);}
 @Post('tickets/:id/reassign-notify') async reassignNotify(@Param('id')id:string,@Req()req:Request){await this.requireTransfer(id,req);return this.service.reassignNotify(id,req.userContext.userId,await this.isManager(id,req));}
 @Post('tickets/:id') async command(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.command(id,body,req.userContext.userId,await this.isManager(id,req),await this.canReview(id,req));}
 @Get('manager/tickets/:id') async manager(@Param('id')id:string,@Req()req:Request){await this.requireManager(id,req);return this.service.get(id,req.userContext.userId,true);}
 @Post('manager/tickets/:id/review') async managerReview(@Param('id')id:string,@Body()body:{revision:number;approve:boolean;note:string},@Req()req:Request){await this.requireReviewer(id,req);return this.service.command(id,{...body,action:'review'},req.userContext.userId,true,true);}
 @Get('customer/:id/:token') customer(@Param('id')id:string,@Param('token')token:string){return this.service.customer(id,token);}
 @Post('customer/:id/:token') confirm(@Param('id')id:string,@Param('token')token:string,@Req()req:Request){return this.service.customer(id,token,req.userContext.userId);}
}
