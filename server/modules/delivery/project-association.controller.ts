import {Controller,Get,Post,Put,Param,Req,Body,Query} from '@nestjs/common';
import {NeedLogin,CanRole} from '@lark-apaas/fullstack-nestjs-core';
import type {Request} from 'express';
import {ProjectAssociationService} from './project-association.service';
@Controller(['api/delivery-migrated/project-association', 'openapi/employee/delivery-migrated/project-association']) @NeedLogin()
export class ProjectAssociationController {
 constructor(private readonly service:ProjectAssociationService){}
 @Get('config') @CanRole(['aiservice_admin']) config(){return this.service.config();}
 @Post('config') @CanRole(['aiservice_admin']) set(@Body()body:unknown,@Req()r:Request){return this.service.setConfig(body,r.userContext.userId);}
 @Get(':id') get(@Param('id')id:string,@Req()r:Request){return this.service.get(id,r.userContext.userId,r.userContext.roles??[]);}
 @Get(':id/ticket') ticketView(@Param('id')id:string,@Req()r:Request){return this.service.ticketView(id,r.userContext.userId,r.userContext.roles??[]);}
 @Get(':id/projects') projects(@Param('id')id:string,@Query('keyword')q='',@Query('cursor')cursor:string,@Req()r:Request){return this.service.projects(id,r.userContext.userId,r.userContext.roles??[],q,cursor);}
 @Put(':id/operator-info') saveOperator(@Param('id')id:string,@Body()b:unknown,@Req()r:Request){return this.service.saveOperator(id,b,r.userContext.userId,!!r.userContext.roles?.some(role=>['aiservice_admin','delivery_manager'].includes(role)));}
 @Post(':id/notify') @CanRole(['aiservice_admin']) notify(@Param('id')id:string,@Req()r:Request){return this.service.notify(id,r.userContext.userId);}
 @Post(':id/complete') complete(@Param('id')id:string,@Body()b:unknown,@Req()r:Request){return this.service.complete(id,b,r.userContext.userId,r.userContext.roles??[]);}
 @Post(':id/change') change(@Param('id')id:string,@Body()b:unknown,@Req()r:Request){return this.service.change(id,b,r.userContext.userId,r.userContext.roles??[]);}
}
