import { BadRequestException, Controller, Get, Header, Param, Query, Req, Res } from '@nestjs/common';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request, Response } from 'express';
import { workStatuses, type WorkStatus } from '../../../shared/work-orders';
import { requireAdminAccess } from '../service-center/admin-access';
import { sendWorkPhoto } from './work-orders.controller';
import { WorkOrdersService } from './work-orders.service';

@Controller(['api/work-archive', 'openapi/employee/work-archive'])
@NeedLogin()
export class WorkArchiveController {
  constructor(private readonly orders: WorkOrdersService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@Req() req: Request, @Query('cursor') cursor?: string, @Query('status') status?: string,
    @Query('number') number?: string, @Query('handler') handler?: string, @Query('project') project?: string, @Query('day') day?: string) {
    requireAdminAccess(req, 'workArchive');
    if (cursor !== undefined && (typeof cursor !== 'string' || cursor.length > 1000) ||
      status !== undefined && (typeof status !== 'string' || !Object.hasOwn(workStatuses, status)) ||
      number !== undefined && (typeof number !== 'string' || number.length > 40) ||
      handler !== undefined && (typeof handler !== 'string' || !/^rec[A-Za-z0-9]+$|^staff-[a-z]+$/.test(handler)) ||
      project !== undefined && (typeof project !== 'string' || !/^rec[A-Za-z0-9]+$|^demo-project$/.test(project)) ||
      day !== undefined && (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)))) {
      throw new BadRequestException('工单筛选条件无效。');
    }
    return this.orders.archive(cursor, status as WorkStatus | undefined, number?.trim(), handler, project, day);
  }

  @Get('filters')
  @Header('Cache-Control', 'private, no-store')
  filters(@Req() req: Request) {
    requireAdminAccess(req, 'workArchive');
    return this.orders.store.nativeStore().then(async runtime =>
      this.orders.directory.archiveFilters(await runtime?.projects()));
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  detail(@Req() req: Request, @Param('id') id: string) {
    requireAdminAccess(req, 'workArchive');
    return this.orders.archiveDetail(id);
  }

  @Get(':id/photos/:photoId')
  async photo(@Req() req: Request, @Res() res: Response, @Param('id') id: string, @Param('photoId') photoId: string) {
    requireAdminAccess(req, 'workArchive');
    const photo = await this.orders.archivePhoto(id, photoId);
    await sendWorkPhoto(this.orders.store, photo, res);
  }
}
