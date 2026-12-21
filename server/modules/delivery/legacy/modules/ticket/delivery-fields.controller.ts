import { Body, Controller, ForbiddenException, Get, Header, Param, Post, Put, Req, Query } from '@nestjs/common';
import { CanRole, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import type { DeliveryFieldDocument, DeliverySubsystem } from '@shared/delivery-source/api.interface';
import { DeliveryFieldsService } from './delivery-fields.service';
import { DeliverySurveyApprovalService } from '../../../survey-approval.service';
import { ErpContractService } from '../../../erp-contract.service';
import { SaveContractDeliverySourceDto, SaveDeliveryFieldsDto } from './delivery-fields.dto';
import { SubsystemAssociationService } from './subsystem-association.service';
import { TicketSupportService } from './ticket-support.service';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import { DeliveryPermissionService } from '../settings/delivery-permission.service';

@Controller(['api/delivery-migrated/delivery', 'openapi/employee/delivery-migrated/delivery'])
@NeedLogin()
export class DeliveryFieldsController {
  constructor(private readonly fields: DeliveryFieldsService, private readonly surveyApprovals: DeliverySurveyApprovalService, private readonly erpContracts: ErpContractService, private readonly associations: SubsystemAssociationService, private readonly permission: DeliveryPermissionService, private readonly support: TicketSupportService) {}

  @Get('tickets/:id/subsystem-association')
  association(@Param('id') id: string, @Req() req: Request, @Query() query: { search?: string; cursor?: string; pageSize?: string }) {
    return this.associations.get(id, req.userContext.userId, !!req.userContext.roles?.some(role => ['aiservice_admin', 'delivery_manager'].includes(role)), query);
  }

  @Put('tickets/:id/subsystem-association')
  saveAssociation(@Param('id') id: string, @Body() body: unknown, @Req() req: Request) {
    return this.associations.save(id, body, req.userContext.userId, !!req.userContext.roles?.some(role => ['aiservice_admin', 'delivery_manager'].includes(role)));
  }

  @Get('contracts/:id/survey-approvals')
  @CanRole(['aiservice_admin','delivery_manager'])
  surveyApprovalReferences(@Param('id') id: string) { return this.surveyApprovals.forContract(id); }

  /** 销售合同下拉：直接取 ERP（CRM Base 合同表），keyword 搜索 + 分页。 */
  @Get('erp-contracts')
  @CanRole(['aiservice_admin','delivery_manager'])
  listErpContracts(
    @Query('keyword') keyword = '',
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '30',
  ) {
    const p = Math.max(1, Math.min(200, Number(page) || 1));
    const size = Math.max(1, Math.min(100, Number(pageSize) || 30));
    return this.erpContracts.search(String(keyword ?? ''), p, size);
  }

  /** 选中 ERP 合同后落地本地 dly_contract，返回可用的 contractId。 */
  @Post('erp-contracts/ensure')
  @CanRole(['aiservice_admin','delivery_manager'])
  ensureErpContract(@Body() body: { recordId?: string; docNo?: string; title?: string; customerName?: string | null; approvalStatus?: string; owner?: string | null; salesName?: string | null }) {
    const docNo = String(body?.docNo ?? '').trim();
    if (!docNo) return { contractId: null, created: false, error: '合同号缺失' };
    return this.erpContracts.ensureLocal({
      recordId: String(body?.recordId ?? ''),
      docNo,
      title: String(body?.title ?? ''),
      customerName: body?.customerName ?? null,
      approvalStatus: String(body?.approvalStatus ?? ''),
      owner: body?.owner ?? null,
      salesName: body?.salesName ?? null,
    });
  }

  @Get('map-config')
  mapConfig() {
    return {
      key: process.env.AMAP_JS_API_KEY || null,
      securityJsCode: process.env.AMAP_SECURITY_CONFIG || process.env.AMAP_JS_SECURITY_CODE || null,
      serviceHost: process.env.AMAP_SERVICE_HOST || null,
    };
  }

  @Get('tickets/:id/fields')
  @Header('Cache-Control', 'private, no-store')
  async get(@Param('id') id: string, @Req() req: Request): Promise<DeliveryFieldDocument> {
    const row = await this.support.getTicketOrThrow(id);
    const actor = await this.permission.actionActor(req.userContext.userId, req.userContext.roles);
    const values = readDeliveryFieldValues(row.deliveryFields);
    const external = await this.permission.externalDebugging(row.deliveryFields);
    const own = !!actor.staffId && [values.projectManagerStaffId, values.constructionStaffId,
      values.debugStaffId, values.assistDebugStaffId, row.handlerStaffId].includes(actor.staffId);
    const canRead = actor.admin || own ||
      (row.needConstruction && actor.permissions.has('delivery_construction:view_all')) ||
      actor.permissions.has('delivery_debugging:view_all') ||
      (external && actor.permissions.has('delivery_debugging:external_view'));
    if (!canRead) throw new ForbiddenException('无权查看本工单');
    const surveyApproval = canRead && row.contractId
      ? await this.surveyApprovals.safeForContract(row.contractId)
      : null;
    return { ...await this.fields.get(id, { approval: surveyApproval }),
      availableActions: await this.permission.ticketActions(row, req.userContext.userId, req.userContext.roles) };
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

  @Put('tickets/:id/construction-provider')
  async transferConstruction(
    @Param('id') id: string,
    @Body('staffId') staffId: string,
    @Body('revision') revision: number,
    @Req() req: Request,
  ) {
    const row = await this.support.getTicketOrThrow(id);
    const actions = await this.permission.ticketActions(row, req.userContext.userId, req.userContext.roles);
    if (!actions.includes('construction:transfer')) throw new ForbiddenException('无权转派当前施工任务');
    return this.fields.transferConstruction(id, String(staffId ?? ''), Number(revision), req.userContext.userId);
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
