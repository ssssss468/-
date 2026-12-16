import { Body, Controller, Get, Post, Param, Req } from '@nestjs/common';
import { NeedLogin, CanRole } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { AcceptanceExecutionService } from './acceptance-execution.service';
@Controller(['api/delivery-migrated/acceptance', 'openapi/employee/delivery-migrated/acceptance']) @NeedLogin()
export class AcceptanceExecutionController {
  constructor(private readonly service:AcceptanceExecutionService){}
  @Get('tickets/:id') get(@Param('id')id:string,@Req()req:Request){return this.service.get(id,req.userContext.userId);}
  @Post('tickets/:id') command(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.command(id,body,req.userContext.userId);}
  @Get('manager/tickets/:id') @CanRole(['aiservice_admin','delivery_manager']) manager(@Param('id')id:string,@Req()req:Request){return this.service.get(id,req.userContext.userId,true);}
}
