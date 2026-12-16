import { Controller, ForbiddenException, Get, Post, Query, Req } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { canManageAdminAccess } from '../service-center/admin-access';
import { ResponsibilitySyncService } from './responsibility-sync.service';

@Controller(['api/responsibility-sync', 'openapi/employee/responsibility-sync'])
@NeedLogin()
export class ResponsibilitySyncController {
  constructor(private readonly service: ResponsibilitySyncService) {}
  @Post('run')
  async run(@Req() request: Request, @Query('kind') kind: string) {
    if (!canManageAdminAccess(request) || !['documents','outbounds'].includes(kind)) throw new ForbiddenException('仅管理员可运行责任任务');
    return this.service.run(kind as 'documents' | 'outbounds');
  }
  @Get('status')
  status(@Req() request: Request) {
    if (!canManageAdminAccess(request)) throw new ForbiddenException('仅管理员可查看任务状态');
    return this.service.status();
  }
}
