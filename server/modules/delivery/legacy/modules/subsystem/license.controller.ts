import {
  Body,
  Controller,
  Post,
  Get,
  ServiceUnavailableException,
  BadRequestException,
} from '@nestjs/common';
import { NeedLogin, CanRole } from '@lark-apaas/fullstack-nestjs-core';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
@Controller('api/delivery-migrated/software-licenses')
@NeedLogin()
export class LicenseController {
  constructor(private readonly http: HttpService) {}
  @CanRole(['aiservice_admin'])
  @Get('configuration')
  configuration() {
    return {
      readConfigured: !!process.env.LICENSE_SERVICE_URL && !!process.env.LICENSE_SERVICE_TOKEN,
      writesEnabled: false,
      message:
        '授权系统的逐用户身份映射、写入鉴权及审批回调尚未对接；申请/审核未开放，不生成演示审批结果。',
    };
  }
  @CanRole(['aiservice_admin'])
  @Post('options')
  options(@Body() body: { apply_type?: number }) {
    const apply = body?.apply_type ?? 0;
    if (!Number.isInteger(apply) || apply < 0 || apply > 4)
      throw new BadRequestException('申请类型不正确');
    return this.query('get_select_option', { apply_type: apply });
  }
  @CanRole(['aiservice_admin'])
  @Post('list')
  list(
    @Body()
    body: unknown,
  ) {
    return this.query('get_all_data', body);
  }
  @CanRole(['aiservice_admin'])
  @Post('detail')
  detail(
    @Body()
    body: unknown,
  ) {
    return this.query('get_examine_data', body);
  }
  @CanRole(['aiservice_admin'])
  @Post('progress')
  progress(
    @Body()
    body: unknown,
  ) {
    return this.query('get_yzj_process_data', body);
  }
  async query(action: string, body: unknown) {
    const base = process.env.LICENSE_SERVICE_URL,
      token = process.env.LICENSE_SERVICE_TOKEN;
    if (!base || !token)
      throw new ServiceUnavailableException(
        '软件授权系统尚未配置，请由管理员完成接口及人员权限映射',
      );
    const response = await firstValueFrom(
      this.http.post(base.replace(/\/$/, '') + '/admin/license_apply/' + action, body, {
        headers: { Token: token },
        timeout: 15000,
      }),
    );
    if (response.data?.code === 50014)
      throw new ServiceUnavailableException('授权系统会话失效，请由管理员更新服务端接入配置');
    return response.data;
  }
}
