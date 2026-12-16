import {
  BadRequestException, Body, Controller, Get, Header, Param, Post, Query, Req, Res, UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request, Response } from 'express';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { WorkAction } from '../../../shared/work-orders';
import { demoMode, type StoredPhoto, type UploadedPhoto } from './work-order.model';
import { adminAccess } from '../service-center/admin-access';
import { WorkOrdersService } from './work-orders.service';
import type { WorkStore } from './work-store';

export const photoLimits = { limits: { fileSize: 10 * 1024 * 1024, fields: 10, fieldSize: 4096 } };
export async function sendWorkPhoto(store: WorkStore, photo: StoredPhoto, res: Response) {
  await store.download(photo, async (body) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', photo.mime);
    res.setHeader('Content-Disposition', "inline; filename*=UTF-8''" + encodeURIComponent(photo.name.replace(/[\uD800-\uDFFF]/gu, '�')));
    await pipeline(Buffer.isBuffer(body) ? Readable.from([body]) : body, res);
  });
}

@Controller(['api/work-orders', 'openapi/employee/work-orders'])
@NeedLogin()
export class WorkOrdersController {
  constructor(private readonly orders: WorkOrdersService) {}

  private actor(req: Request) {
    if (req.userContext?.isSystemAccount || !req.userContext?.userId)
      return this.orders.directory.staff(undefined, demoMode() ? req.get('x-aiservice-demo-staff') : undefined);
    return this.orders.directory.staff(req.userContext.userId, demoMode() ? req.get('x-aiservice-demo-staff') : undefined);
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Req() req: Request) {
    this.orders.store.ensure();
    return { orders: await this.orders.list(await this.actor(req)), demo: demoMode() };
  }

  @Get('schedule')
  @Header('Cache-Control', 'private, no-store')
  async schedule(@Req() req: Request, @Query('day') day?: string) {
    this.orders.store.ensure();
    if (day !== undefined && typeof day !== 'string') throw new BadRequestException('请选择有效的日程日期。');
    return this.orders.schedule(await this.actor(req), day);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  async detail(@Req() req: Request, @Param('id') id: string) {
    this.orders.store.ensure();
    return this.orders.detail(id, this.actor(req));
  }

  @Get(':id/project')
  @Header('Cache-Control', 'private, no-store')
  async project(@Req() req: Request, @Param('id') id: string) {
    this.orders.store.ensure();
    return this.orders.projectProfile(id, await this.actor(req), adminAccess(req).read.includes('projects'));
  }

  @Post(':id/action')
  async action(@Req() req: Request, @Param('id') id: string, @Body() body: WorkAction) {
    this.orders.store.ensure();
    if (!body || typeof body !== 'object' || !['accept', 'assign', 'contact', 'schedule', 'transferVisit', 'requestExternalVisit', 'assignExternalVisit', 'cancelExternalVisit', 'retryTransferNotification', 'cancelVisit', 'mode', 'checkIn'].includes(body.type))
      throw new BadRequestException('工单操作不受支持。');
    return this.orders.action(id, await this.actor(req), body);
  }

  @Post(':id/complete')
  @UseInterceptors(FilesInterceptor('files', 3, photoLimits))
  async complete(@Req() req: Request, @Param('id') id: string, @Body() body: Record<string, unknown>,
    @UploadedFiles() files: UploadedPhoto[] = []) {
    this.orders.store.ensure();
    return this.orders.complete(id, await this.actor(req), body, files);
  }

  @Get(':id/photos/:photoId')
  async photo(@Req() req: Request, @Res() res: Response, @Param('id') id: string, @Param('photoId') photoId: string) {
    this.orders.store.ensure();
    const photo = await this.orders.photo(id, photoId, await this.actor(req));
    await sendWorkPhoto(this.orders.store, photo, res);
  }
}
