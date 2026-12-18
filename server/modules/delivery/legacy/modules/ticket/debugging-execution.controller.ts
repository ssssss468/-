import { Body,Controller,Get,Post,Put,Param,Req } from '@nestjs/common';
import { NeedLogin,CanRole } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { DebuggingExecutionService } from './debugging-execution.service';
const MANAGER_ROLES=['aiservice_admin','delivery_manager'];
const isManager=(req:Request)=>!!req.userContext.roles?.some(r=>MANAGER_ROLES.includes(r));
@Controller(['api/delivery-migrated/debugging', 'openapi/employee/delivery-migrated/debugging']) @NeedLogin()
export class DebuggingExecutionController {
 constructor(private readonly service:DebuggingExecutionService){}
 @Get('tickets/:id/assist-work-hours') assistWork(@Param('id')id:string,@Req()req:Request){return this.service.assistWork(id,req.userContext.userId);}
 @Post('tickets/:id/assist-work-hours') submitAssistWork(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.submitAssistWork(id,body,req.userContext.userId);}
 @Get('tickets/:id') get(@Param('id')id:string,@Req()req:Request){return this.service.get(id,req.userContext.userId);}
 @Get('tickets/:id/review') reviewInfo(@Param('id')id:string,@Req()req:Request){return this.service.reviewInfo(id,req.userContext.userId);}
 @Get('tickets/:id/review-execution') async reviewExecution(@Param('id')id:string,@Req()req:Request){return (await this.service.reviewInfo(id,req.userContext.userId)).execution;}
 @Put('tickets/:id/operator-info') saveOperatorInfo(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.saveOperatorInfo(id,body,req.userContext.userId);}
 @Post('tickets/:id/review') review(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.review(id,body,req.userContext.userId);}
 @Get('tickets/:id/assist-debug') assistInfo(@Param('id')id:string,@Req()req:Request){return this.service.assistInfo(id,req.userContext.userId,isManager(req));}
 @Post('tickets/:id/assist-dispatch') triggerAssistDispatch(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.triggerAssistDispatch(id,body,req.userContext.userId,isManager(req));}
 @Get('tickets/:id/assist-dispatch/:requestId') assistDispatchInfo(@Param('id')id:string,@Param('requestId')requestId:string,@Req()req:Request){return this.service.assistDispatchInfo(id,requestId,req.userContext.userId,isManager(req));}
 @Post('tickets/:id/assist-debug') assist(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.assist(id,body,req.userContext.userId,isManager(req));}
 @Post('tickets/:id/makeup') makeup(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.visitRecord(id,'makeup',body,req.userContext.userId);}
 @Post('tickets/:id/assist-hours') hours(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.visitRecord(id,'assistHours',body,req.userContext.userId);}
 @Post('tickets/:id/reassign-notify') reassignNotify(@Param('id')id:string,@Req()req:Request){return this.service.reassignNotify(id,req.userContext.userId,isManager(req));}
 @Post('tickets/:id') command(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.command(id,body,req.userContext.userId);}
 @Get('manager/tickets/:id') @CanRole(MANAGER_ROLES) manager(@Param('id')id:string,@Req()req:Request){return this.service.get(id,req.userContext.userId,true);}
 @Post('manager/tickets/:id/review') @CanRole(MANAGER_ROLES) managerReview(@Param('id')id:string,@Body()body:{revision:number;approve:boolean;note:string},@Req()req:Request){return this.service.command(id,{...body,action:'review'},req.userContext.userId,true);}
 @Get('customer/:id/:token') customer(@Param('id')id:string,@Param('token')token:string){return this.service.customer(id,token);}
 @Post('customer/:id/:token') confirm(@Param('id')id:string,@Param('token')token:string,@Req()req:Request){return this.service.customer(id,token,req.userContext.userId);}
}
