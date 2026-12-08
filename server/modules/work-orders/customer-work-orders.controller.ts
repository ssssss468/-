import {
  ArgumentsHost, Body, Catch, Controller, Get, Header, HttpCode, HttpException,
  Param, Post, Req, Res, UploadedFiles, UseFilters, UseInterceptors, type ExceptionFilter,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { CustomerAccess } from './customer-access';
import { photoLimits, sendWorkPhoto } from './work-orders.controller';
import { WorkOrdersService } from './work-orders.service';
import type { UploadedPhoto } from './work-order.model';

@Catch()
class CustomerWorkOrderErrors implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (res.headersSent) return;
    res.set('Cache-Control', 'private, no-store');
    const status = error instanceof HttpException ? error.getStatus() : 502;
    res.status(status).json({ message: error instanceof HttpException && status < 500 ?
      error.message : '服务暂时无法完成此操作，请稍后重试。' });
  }
}

// The customer gateway forwards only /api/customer/* here. Staff routes keep platform CSRF protection.
@Controller('customer-api')
@UseFilters(CustomerWorkOrderErrors)
export class CustomerWorkOrdersController {
  constructor(private readonly orders: WorkOrdersService, private readonly access: CustomerAccess) {}

  @Get('session')
  @Header('Cache-Control', 'private, no-store')
  async session(@Req() req: Request) {
    return this.access.profile(await this.access.customer(req));
  }

  @Post('auth/sms')
  @Header('Cache-Control', 'private, no-store')
  async send(@Req() req: Request, @Body() body: Record<string, unknown>) {
    this.orders.store.ensure();
    this.access.mutationOrigin(req);
    return this.access.send(body.phone);
  }

  @Post('auth/login')
  @Header('Cache-Control', 'private, no-store')
  async login(@Req() req: Request, @Body() body: Record<string, unknown>, @Res({ passthrough: true }) res: Response) {
    this.orders.store.ensure();
    this.access.mutationOrigin(req);
    return this.access.login(body.phone, body.code, res);
  }

  @Post('auth/logout')
  @HttpCode(204)
  logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.access.mutationOrigin(req);
    this.access.logout(res);
  }

  @Get('projects')
  @Header('Cache-Control', 'private, no-store')
  async projects(@Req() req: Request) {
    return this.orders.directory.projects(await this.access.customer(req));
  }

  @Get('tickets')
  @Header('Cache-Control', 'private, no-store')
  async list(@Req() req: Request) {
    return this.orders.customerList(await this.access.customer(req));
  }

  @Get('tickets/:id')
  @Header('Cache-Control', 'private, no-store')
  async detail(@Req() req: Request, @Param('id') id: string) {
    return this.orders.customerDetail(id, await this.access.customer(req));
  }

  @Post('tickets')
  @UseInterceptors(FilesInterceptor('files', 3, photoLimits))
  async create(@Req() req: Request, @Body() body: Record<string, unknown>, @UploadedFiles() files: UploadedPhoto[] = []) {
    this.access.mutationOrigin(req);
    return this.orders.create(await this.access.customer(req), body, files);
  }

  @Post('tickets/:id/visit-confirmation')
  async confirmVisit(@Req() req: Request, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    this.access.mutationOrigin(req);
    return this.orders.confirmVisit(id, await this.access.customer(req), body);
  }

  @Post('tickets/:id/rating')
  async rate(@Req() req: Request, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    this.access.mutationOrigin(req);
    return this.orders.rate(id, await this.access.customer(req), body);
  }

  @Get('tickets/:id/photos/:photoId')
  async photo(@Req() req: Request, @Res() res: Response, @Param('id') id: string, @Param('photoId') photoId: string) {
    const photo = await this.orders.photo(id, photoId, await this.access.customer(req));
    await sendWorkPhoto(this.orders.store, photo, res);
  }
}
