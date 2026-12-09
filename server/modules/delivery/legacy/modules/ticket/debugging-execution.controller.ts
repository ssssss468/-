import { Body,Controller,Get,Post,Param,Req } from '@nestjs/common';
import { NeedLogin,CanRole } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { DebuggingExecutionService } from './debugging-execution.service';
@Controller('api/delivery-migrated/debugging') @NeedLogin()
export class DebuggingExecutionController {
 constructor(private readonly service:DebuggingExecutionService){}
 @Get('tickets/:id') get(@Param('id')id:string,@Req()req:Request){return this.service.get(id,req.userContext.userId);}
 @Post('tickets/:id') command(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.command(id,body,req.userContext.userId);}
 @Get('manager/tickets/:id') @CanRole(['aiservice_admin','delivery_manager']) manager(@Param('id')id:string,@Req()req:Request){return this.service.get(id,req.userContext.userId,true);}
 @Post('manager/tickets/:id/review') @CanRole(['aiservice_admin','delivery_manager']) review(@Param('id')id:string,@Body()body:{revision:number;approve:boolean;note:string},@Req()req:Request){return this.service.command(id,{...body,action:'review'},req.userContext.userId,true);}
 @Get('customer/:id/:token') customer(@Param('id')id:string,@Param('token')token:string){return this.service.customer(id,token);}
 @Post('customer/:id/:token') confirm(@Param('id')id:string,@Param('token')token:string,@Req()req:Request){return this.service.customer(id,token,req.userContext.userId);}
}
