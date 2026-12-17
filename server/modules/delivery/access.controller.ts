import {DeliveryDirectoryService} from './directory.service';
import {Controller,Get,Req,Post,Body,ForbiddenException} from '@nestjs/common';
import {NeedLogin} from '@lark-apaas/fullstack-nestjs-core';
import type {Request} from 'express';
@Controller(['api/delivery-migrated', 'openapi/employee/delivery-migrated']) @NeedLogin()
export class DeliveryAccessController{
 constructor(private readonly directory:DeliveryDirectoryService){}
 @Post('directory/refresh') refresh(@Req()req:Request,@Body()body?:{retry?:boolean}){if(!req.userContext.roles?.some(r=>['aiservice_admin','delivery_manager'].includes(r)))throw new ForbiddenException('无权读取交付目录');return this.directory.start(body?.retry===true);}
 @Get('access') access(@Req()req:Request){return {canManage:!!req.userContext.roles?.some(r=>['aiservice_admin','delivery_manager'].includes(r)),canManageLicenses:!!req.userContext.roles?.includes('aiservice_admin'),mobilePath:'/delivery/m'};}
}
