import { Body, Controller, Get, Param, Post, Put, Req, Query } from '@nestjs/common';
import { CanRole, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import type { DeliveryFieldDocument, DeliverySubsystem } from '@shared/delivery-source/api.interface';
import { DeliveryFieldsService } from './delivery-fields.service';
import { DeliverySurveyApprovalService } from '../../../survey-approval.service';
import { SaveContractDeliverySourceDto, SaveDeliveryFieldsDto } from './delivery-fields.dto';

@Controller('api/delivery-migrated/delivery')
@NeedLogin()
export class DeliveryFieldsController {
  constructor(private readonly fields: DeliveryFieldsService, private readonly surveyApprovals: DeliverySurveyApprovalService) {}

  @Get('contracts/:id/survey-approvals')
  @CanRole(['aiservice_admin','delivery_manager'])
  surveyApprovalReferences(@Param('id') id: string) { return this.surveyApprovals.forContract(id); }

  @Get('map-config')
  @CanRole(['aiservice_admin','delivery_manager'])
  mapConfig() {
    return {
      key: process.env.AMAP_JS_API_KEY || null,
      securityJsCode: process.env.AMAP_SECURITY_CONFIG || process.env.AMAP_JS_SECURITY_CODE || null,
      serviceHost: process.env.AMAP_SERVICE_HOST || null,
    };
  }

  @Get('tickets/:id/fields')
  @CanRole(['aiservice_admin','delivery_manager'])
  get(@Param('id') id: string): Promise<DeliveryFieldDocument> {
    return this.fields.get(id);
  }

  @Get('contracts/:id/create-context')
  @CanRole(['aiservice_admin','delivery_manager'])
  createContext(@Param('id') id: string) {
    return this.fields.createContext(id);
  }

  @Get('project-manager')
  @CanRole(['aiservice_admin','delivery_manager'])
  manager(
    @Query('province') province: string,
    @Query('city') city: string,
    @Query('district') district: string,
    @Query('town') town = '',
  ) {
    return this.fields.resolveManager(province, city, district, town);
  }

  @Put('tickets/:id/fields')
  @CanRole(['aiservice_admin','delivery_manager'])
  save(@Param('id') id: string, @Body() body: SaveDeliveryFieldsDto, @Req() req: Request) {
    return this.fields.save(id, body, req.userContext.userId);
  }

  @Put('contracts/:id/source-fields')
  @CanRole(['aiservice_admin'])
  saveSource(
    @Param('id') id: string,
    @Body() body: SaveContractDeliverySourceDto,
    @Req() req: Request,
  ) {
    return this.fields.saveSource(id, body.source, req.userContext.userId);
  }

  @Get('tickets/:id/subsystems')
  @CanRole(['aiservice_admin','delivery_manager'])
  listSubsystems(@Param('id') id: string): Promise<DeliverySubsystem[]> {
    return this.fields.listSubsystems(id);
  }

  @Post('tickets/:id/subsystems')
  @CanRole(['aiservice_admin','delivery_manager'])
  createSubsystem(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    return this.fields.createSubsystem(id, body, req.userContext.userId);
  }
}
