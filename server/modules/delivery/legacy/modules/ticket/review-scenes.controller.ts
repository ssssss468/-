import {Controller,Get,Post,Param,Req,Query,Body} from '@nestjs/common';import {NeedLogin,CanRole} from '@lark-apaas/fullstack-nestjs-core';import type {Request} from 'express';import {ReviewScenesService} from './review-scenes.service';
@Controller(['api/delivery-migrated/review-scenes', 'openapi/employee/delivery-migrated/review-scenes']) @NeedLogin() export class ReviewScenesController{
 constructor(private readonly service:ReviewScenesService){}
 @Get() @CanRole(['aiservice_admin']) list(){return this.service.list();}
 @Post(':id/create') @CanRole(['aiservice_admin']) create(@Param('id')id:string,@Req()req:Request){return this.service.create(id,req.userContext.userId);}
 @Get('mobile-work') @CanRole(['aiservice_admin']) mobileWorks(@Query('role')role:string){return this.service.mobileWorks(role);}
 @Get(':id') @CanRole(['aiservice_admin']) detail(@Param('id')id:string,@Query('view')view:string){return this.service.detail(id,view==='mobile');}
 @Get(':id/mobile-work') @CanRole(['aiservice_admin']) mobileWork(@Param('id')id:string,@Query('role')role:string){return this.service.mobileWork(id,role);}
 @Get(':id/task/:kind') @CanRole(['aiservice_admin']) task(@Param('id')id:string,@Param('kind')kind:string,@Query('role')role:string,@Req()req:Request){return this.service.task(id,kind,role,req.userContext.userId);}
 @Post(':id/task/:kind') @CanRole(['aiservice_admin']) command(@Param('id')id:string,@Param('kind')kind:string,@Query('role')role:string,@Body()body:unknown,@Req()req:Request){return this.service.task(id,kind,role,req.userContext.userId,body);}
 @Post(':id/pc-fixture/:kind') @CanRole(['aiservice_admin']) fixture(@Param('id')id:string,@Param('kind')kind:string,@Req()req:Request){return this.service.pcFixture(id,kind,req.userContext.userId);}
}
