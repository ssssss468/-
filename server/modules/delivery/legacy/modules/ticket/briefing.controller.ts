import { Body,Controller,Get,Post,Put,Param,Req,Inject,BadRequestException,ForbiddenException } from '@nestjs/common';
import { NeedLogin,CanRole,DRIZZLE_DATABASE,type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';import { eq } from 'drizzle-orm';import { z } from 'zod';
import { staff } from '../../database/schema';import { BriefingService } from './briefing.service';
@Controller(['api/delivery-migrated/briefing', 'openapi/employee/delivery-migrated/briefing']) @NeedLogin() export class BriefingController{
 constructor(private readonly service:BriefingService,@Inject(DRIZZLE_DATABASE)private readonly db:PostgresJsDatabase){}
 @Get('identity') identity(@Req()req:Request){return this.service.actor(req.userContext.userId).then(staffId=>({staffId}));}
 @Get('tickets/:id') async get(@Param('id')id:string,@Req()req:Request){const doc=await this.service.get(id,req.userContext.userId);const roles=req.userContext.roles;if(!doc.canTrain&&!doc.canConfirm&&(!Array.isArray(roles)||!roles.some(role=>['aiservice_admin','delivery_manager'].includes(role))))throw new ForbiddenException('无权查看本工单交底资料');if(doc.canConfirm&&!doc.canTrain){doc.state.checkin=null;}return doc;}
 @Get('manager/tickets/:id') @CanRole(['aiservice_admin','delivery_manager']) manager(@Param('id')id:string,@Req()req:Request){return this.service.get(id,req.userContext.userId);}
 @Post('tickets/:id') command(@Param('id')id:string,@Body()body:unknown,@Req()req:Request){return this.service.command(id,body,req.userContext.userId);}
 @Get('bindings') @CanRole(['aiservice_admin']) bindings(){return this.db.select({id:staff.id,name:staff.name,platformUserId:staff.platformUserId}).from(staff);}
 @Put('bindings/:id') @CanRole(['aiservice_admin']) async bind(@Param('id')id:string,@Body()body:unknown){const parsed=z.object({userId:z.string().regex(/^\d+$/).nullable()}).strict().safeParse(body);if(!parsed.success)throw new BadRequestException('请选择有效的妙搭登录人员');await this.db.update(staff).set({platformUserId:parsed.data.userId,updatedAt:new Date()}).where(eq(staff.id,id));return {success:true};}
}
