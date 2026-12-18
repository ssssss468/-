import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { CanRole, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type {
  SysParamItem,
  SysParamListResponse,
} from '@shared/delivery-source/api.interface';
import { UpdateSysParamDto } from './settings.dto';
import { SettingsService } from './settings.service';

@Controller(['api/delivery-migrated/settings', 'openapi/employee/delivery-migrated/settings'])
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('params')
  @NeedLogin()
  async listSysParams(): Promise<SysParamListResponse> {
    return this.settingsService.listSysParams();
  }

  @NeedLogin()
  @CanRole(['aiservice_admin'])
  @Patch('params/:key')
  async updateSysParam(
    @Param('key') key: string,
    @Body() dto: UpdateSysParamDto,
  ): Promise<SysParamItem> {
    return this.settingsService.updateSysParam(key, dto);
  }
}
