import {DeliveryDirectoryService} from './directory.service';
import {Controller,Get,Req,Post,Body,ForbiddenException} from '@nestjs/common';
import {NeedLogin} from '@lark-apaas/fullstack-nestjs-core';
import type {Request} from 'express';
import {DeliveryPermissionService} from './legacy/modules/settings/delivery-permission.service';
@Controller(['api/delivery-migrated', 'openapi/employee/delivery-migrated']) @NeedLogin()
export class DeliveryAccessController{
 constructor(private readonly directory:DeliveryDirectoryService, private readonly permission:DeliveryPermissionService){}
 @Post('directory/refresh') refresh(@Req()req:Request,@Body()body?:{retry?:boolean}){if(!req.userContext.roles?.some(r=>['aiservice_admin','delivery_manager'].includes(r)))throw new ForbiddenException('无权读取交付目录');return this.directory.start(body?.retry===true);}
 @Get('access') async access(@Req()req:Request){
  const staffId=await this.permission.resolveStaffIdByUserId(req.userContext.userId);
  const permissions=await this.permission.permissionsForStaff(staffId,req.userContext.roles);
  const manager=!!req.userContext.roles?.some(r=>['aiservice_admin','delivery_manager'].includes(r));
  return {canManage:manager||permissions.has('delivery_construction:view_all')||permissions.has('delivery_debugging:view_all')||permissions.has('delivery_debugging:external_view'),canManageLicenses:!!req.userContext.roles?.includes('aiservice_admin'),mobilePath:'/delivery/m'};
 }
}
