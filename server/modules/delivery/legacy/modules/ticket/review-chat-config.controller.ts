import {Body,Controller,Get,Post,Req} from '@nestjs/common';
import {NeedLogin,CanRole} from '@lark-apaas/fullstack-nestjs-core';
import type {Request} from 'express';
import {ReviewChatConfigService} from './review-chat-config.service';
/** 审核群配置：仅管理员可查看与修改；修改后由下一次推送/审核即时生效，无需重新发布。 */
@Controller(['api/delivery-migrated/review-chat-config', 'openapi/employee/delivery-migrated/review-chat-config']) @NeedLogin()
export class ReviewChatConfigController {
 constructor(private readonly service:ReviewChatConfigService){}
 @Get() @CanRole(['aiservice_admin']) get(){return this.service.get();}
 @Post() @CanRole(['aiservice_admin']) set(@Body()body:unknown,@Req()r:Request){return this.service.set(body,r.userContext.userId);}
}
