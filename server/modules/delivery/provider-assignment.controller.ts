import { Controller, Get, Post, Param, Req, Body, Query, BadRequestException } from '@nestjs/common';
import { NeedLogin, CanRole } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import { ProviderAssignmentService } from './provider-assignment.service';
import { isBriefingPurpose } from './briefing-files.config';
@Controller(['api/delivery-migrated/provider-assignment', 'openapi/employee/delivery-migrated/provider-assignment'])
@NeedLogin()
export class ProviderAssignmentController {
  constructor(private readonly service: ProviderAssignmentService) {}
  @Get(':id') get(@Param('id') id: string, @Req() r: Request) {
    return this.service.get(id, r.userContext.userId, r.userContext.roles ?? []);
  }
  @Get(':id/people') people(
    @Param('id') id: string,
    @Query('providerId') providerId = '',
    @Query('keyword') q = '',
    @Query('page') p = '1',
    @Req() r: Request,
  ) {
    return this.service.providerStaffOptionsPage(
      id,
      String(providerId ?? ''),
      r.userContext.userId,
      r.userContext.roles ?? [],
      q,
      Number(p),
    );
  }
  /** 服务商下拉（第一级）：本地启用服务商列表。 */
  @Get(':id/providers') providers(
    @Param('id') id: string,
    @Query('keyword') keyword = '',
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '',
    @Req() r: Request,
  ) {
    return this.service.providerOptionsPage(
      id,
      r.userContext.userId,
      r.userContext.roles ?? [],
      String(keyword ?? ''),
      Number(page),
      pageSize === '' ? undefined : Number(pageSize),
    );
  }
  /** 某服务商下的联系人姓名（第二级）：按服务商过滤的启用执行人员。 */
  @Get(':id/provider-staff') providerStaff(
    @Param('id') id: string,
    @Query('providerId') providerId = '',
    @Query('keyword') keyword = '',
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '',
    @Req() r: Request,
  ) {
    return this.service.providerStaffOptionsPage(
      id,
      String(providerId ?? ''),
      r.userContext.userId,
      r.userContext.roles ?? [],
      String(keyword ?? ''),
      Number(page),
      pageSize === '' ? undefined : Number(pageSize),
    );
  }
  /** 施工交底资料/调试交底资料下拉选项（施工管理后台底表）。 */
  @Get(':id/project-lists') projectLists(
    @Param('id') id: string,
    @Query('purpose') purpose = '',
    @Req() r: Request,
  ) {
    const selectedPurpose = String(purpose);
    if (!isBriefingPurpose(selectedPurpose)) throw new BadRequestException('交底资料用途不正确');
    return this.service.projectListOptions(id, r.userContext.userId, r.userContext.roles ?? [], selectedPurpose);
  }
  @Get(':id/details') details(@Param('id') id: string, @Req() r: Request) {
    return this.service.details(id, r.userContext.userId, r.userContext.roles ?? []);
  }
  @Post(':id/complete') complete(@Param('id') id: string, @Body() b: unknown, @Req() r: Request) {
    return this.service.complete(id, b, r.userContext.userId, r.userContext.roles ?? []);
  }
  @Post(':id/cancel-external-debug') cancelExternalDebug(@Param('id') id: string, @Req() r: Request) {
    return this.service.cancelExternalDebug(id, r.userContext.userId, r.userContext.roles ?? []);
  }
  @Post(':id/notify') @CanRole(['aiservice_admin']) notify(
    @Param('id') id: string,
    @Req() r: Request,
  ) {
    return this.service.notify(id, r.userContext.userId);
  }
}
