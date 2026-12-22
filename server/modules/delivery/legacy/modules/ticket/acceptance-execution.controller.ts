import { Body, Controller, Get, Post, Param, Req } from '@nestjs/common';
import { NeedLogin, CanRole } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { AcceptanceExecutionService } from './acceptance-execution.service';
@Controller(['api/delivery-migrated/acceptance', 'openapi/employee/delivery-migrated/acceptance']) @NeedLogin()
export class AcceptanceExecutionController {
  constructor(private readonly service:AcceptanceExecutionService){}
  private isManager(req: Request): boolean {
    return !!req.userContext.roles?.some(role => ['aiservice_admin','delivery_manager'].includes(role));
  }
  @Get('tickets/:id') get(@Param('id')id:string,@Req()req:Request){return this.service.get(id,req.userContext.userId,this.isManager(req));}
  @Post('tickets/:id') command(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.command(id,body,req.userContext.userId,this.isManager(req));}
  @Get('manager/tickets/:id') @CanRole(['aiservice_admin','delivery_manager']) manager(@Param('id')id:string,@Req()req:Request){return this.service.get(id,req.userContext.userId,true);}
}
