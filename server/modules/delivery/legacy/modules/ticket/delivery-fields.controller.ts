import { Body, Controller, ForbiddenException, Get, Header, Inject, Param, Post, Put, Req, Query } from '@nestjs/common';
import { CanRole, DRIZZLE_DATABASE, NeedLogin, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import type { Request } from 'express';
import type { DeliveryFieldDocument, DeliveryFieldValues, DeliverySubsystem } from '@shared/delivery-source/api.interface';
import { DeliveryFieldsService } from './delivery-fields.service';
import { DeliverySurveyApprovalService } from '../../../survey-approval.service';
import { ErpContractService } from '../../../erp-contract.service';
import { SaveContractDeliverySourceDto, SaveDeliveryFieldsDto } from './delivery-fields.dto';
import { SubsystemAssociationService } from './subsystem-association.service';
import { DeliveryPermissionService } from '../settings/delivery-permission.service';
import { ProviderAssignmentService } from '../../../provider-assignment.service';
import { eq } from 'drizzle-orm';
import { ticket } from '../../database/schema';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import { isExternalDebugTicketById } from './external-debug-ticket';
import { deliveryProviderButtons } from '@shared/delivery-source/ticket-actions';
import { editableDeliveryFields, type DeliveryEditableField } from '@shared/delivery-source/ticket-edit-permissions';
import { assertCanCreateDeliveryTicket, INTERNAL_STAFF_TYPES } from './ticket-create-access';
import { briefingFilesFor } from '../../../briefing-files.config';

@Controller(['api/delivery-migrated/delivery', 'openapi/employee/delivery-migrated/delivery'])
@NeedLogin()
export class DeliveryFieldsController {
  constructor(private readonly fields: DeliveryFieldsService, private readonly surveyApprovals: DeliverySurveyApprovalService, private readonly erpContracts: ErpContractService, private readonly associations: SubsystemAssociationService, private readonly permission: DeliveryPermissionService, private readonly providerAssignments: ProviderAssignmentService, @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}

  @Get('tickets/:id/subsystem-association')
  association(@Param('id') id: string, @Req() req: Request, @Query() query: { search?: string; cursor?: string; pageSize?: string }) {
    return this.associations.get(id, req.userContext.userId, !!req.userContext.roles?.some(role => ['aiservice_admin', 'delivery_manager'].includes(role)), query);
  }

  @Get('tickets/:id/briefing-options')
  @Header('Cache-Control', 'private, no-store')
  async briefingOptions(@Param('id') id: string) {
    await this.fields.context(id);
    return {
      construction: briefingFilesFor('construction'),
      debugging: briefingFilesFor('debugging'),
    };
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
    @Query('projectId') projectId = '',
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '30',
  ) {
    const p = Math.max(1, Math.min(200, Number(page) || 1));
    const size = Math.max(1, Math.min(100, Number(pageSize) || 30));
    const linkedProjectId = String(projectId ?? '').trim();
    if (linkedProjectId) return this.erpContracts.searchByProject(linkedProjectId, p, size);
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

  @Get('intake/contracts')
  @Header('Cache-Control', 'private, no-store')
  async intakeContracts(@Req() req: Request, @Query('keyword') keyword = '') {
    await assertCanCreateDeliveryTicket(req, this.permission);
    const { items } = await this.erpContracts.search(keyword.trim().slice(0, 201), 1, 2, true);
    return { items: items.map(({ recordId, docNo, title, approvalStatus, requirementIssues }) =>
      ({ recordId, docNo, title, approvalStatus, requirementIssues })), total: items.length, hasMore: false };
  }

  @Post('intake/contracts/ensure')
  async ensureIntakeContract(@Body() body: { recordId?: string; docNo?: string }, @Req() req: Request) {
    await assertCanCreateDeliveryTicket(req, this.permission);
    return this.ensureErpContract({ recordId: body?.recordId, docNo: body?.docNo });
  }

  @Get('intake/contracts/:id/create-context')
  @Header('Cache-Control', 'private, no-store')
  async intakeCreateContext(@Param('id') id: string, @Req() req: Request) {
    await assertCanCreateDeliveryTicket(req, this.permission);
    const { needConstruction, debugMode, source } = await this.fields.createContext(id);
    const { salesUserId, salesName, acceptanceRequirement, serviceLevel, deliveryAddress } = source;
    return { needConstruction, debugMode, source: { salesUserId, salesName, acceptanceRequirement, serviceLevel, deliveryAddress } };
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
    const actions = await this.actionsFor(id, req);
    const { row } = await this.fields.context(id);
    const surveyApproval = row.contractId
      ? await this.surveyApprovals.safeForContract(row.contractId)
      : null;
    const doc = await this.fields.get(id, { approval: surveyApproval }, req.userContext.roles ?? []);
    const editableFields = await this.editableFieldsFor(id, req, doc.values, row);
    return { ...doc, availableActions: actions, editableFields };
  }

  private async editableFieldsFor(
    id: string,
    req: Request,
    values: DeliveryFieldValues,
    row: {
      ticketType: string;
      needConstruction: boolean | null;
      dispatchMode: string | null;
      currentNode: string | null;
      status: string;
      projectId: string | null;
      deliveryFields: unknown;
    },
  ): Promise<DeliveryEditableField[]> {
    if (row.ticketType !== 'delivery') return [];
    const staffId = await this.permission.resolveStaffIdByUserId(req.userContext.userId);
    const roles = req.userContext.roles;
    const manager = !!roles?.some(role => ['aiservice_admin', 'delivery_manager'].includes(role));
    const perms = await this.permission.permissionsForStaff(staffId, roles);
    const staffType = staffId ? await this.permission.staffType(staffId) : null;
    const internal = !!staffType && INTERNAL_STAFF_TYPES.has(staffType);
    const externalDebugging = await isExternalDebugTicketById(this.db, id);
    return editableDeliveryFields({
      manager,
      internal,
      staffId,
      permissions: perms,
      projectManagerStaffId: values.projectManagerStaffId,
      constructionStaffId: values.constructionStaffId,
      debugStaffId: values.debugStaffId,
      assistDebugStaffId: values.assistDebugStaffId,
      needConstruction: row.needConstruction ?? null,
      dispatchMode: row.dispatchMode ?? null,
      externalDebugging,
      ticket: {
        ticketType: row.ticketType,
        needConstruction: row.needConstruction,
        dispatchMode: row.dispatchMode,
        currentNode: row.currentNode,
        status: row.status,
        projectId: row.projectId,
        deliveryFields: row.deliveryFields,
      },
    });
  }

  private async actionsFor(id: string, req: Request): Promise<string[]> {
    const staffId = await this.permission.resolveStaffIdByUserId(req.userContext.userId);
    const roles = req.userContext.roles;
    const manager = !!roles?.some(role => ['aiservice_admin', 'delivery_manager'].includes(role));
    const perms = await this.permission.permissionsForStaff(staffId, roles);
    const [row] = await this.db.select({
      createdBy: ticket.createdBy,
      ticketType: ticket.ticketType,
      currentNode: ticket.currentNode,
      status: ticket.status,
      needConstruction: ticket.needConstruction,
      dispatchMode: ticket.dispatchMode,
      handlerStaffId: ticket.handlerStaffId,
      projectId: ticket.projectId,
      deliveryFields: ticket.deliveryFields,
    }).from(ticket).where(eq(ticket.id, id)).limit(1);
    if (!row) throw new ForbiddenException('工单不存在或无权查看');
    const staffType = staffId ? await this.permission.staffType(staffId) : null;
    const internal = !!staffId && staffType !== 'provider_engineer' && !!staffType;
    const values = readDeliveryFieldValues(row.deliveryFields ?? {});
    const isProjectManager = internal && values.projectManagerStaffId === staffId;
    const isAssignedDebugger = internal && values.debugStaffId === staffId;
    const canRead = manager ||
      perms.has('delivery_construction:view_all') ||
      perms.has('delivery_debugging:view_all') ||
      perms.has('delivery_construction:review') ||
      perms.has('delivery_debugging:external_review') ||
      perms.has('delivery_construction:transfer') ||
      perms.has('delivery_debugging:transfer') ||
      isProjectManager ||
      isAssignedDebugger ||
      row.createdBy === req.userContext.userId ||
      row.handlerStaffId === staffId;
    if (!canRead) throw new ForbiddenException('无权查看本工单服务商信息');
    if (row.ticketType !== 'delivery') return [];
    const external = await isExternalDebugTicketById(this.db, id);
    const ended = ['completed', 'closed', 'cancelled'].includes(row.status);
    const buttons = deliveryProviderButtons(
      { ...row, ticketType: row.ticketType },
      { manager, internal, staffId, permissions: perms },
      external,
      ended,
    );
    const actions: string[] = [];
    if (!ended) {
      if (buttons.constructionReview) actions.push('construction:review');
      if (buttons.externalDebugReview) actions.push('debugging:review');
    }
    if (buttons.constructionTransfer) actions.push('construction:transfer');
    const pcDebugTransfer = manager && row.dispatchMode !== 'none' && !ended;
    if (buttons.debuggingTransfer || pcDebugTransfer) actions.push('debugging:transfer');
    return actions;
  }

  @Get('contracts/:id/create-context')
  @CanRole(['aiservice_admin','delivery_manager'])
  createContext(@Param('id') id: string) {
    return this.fields.createContext(id);
  }

  @Get('project-manager')
  manager(
    @Query('province') province: string,
    @Query('city') city: string,
    @Query('district') district: string,
    @Query('town') town = '',
  ) {
    return this.fields.resolveManager(province, city, district, town);
  }

  @Put('tickets/:id/fields')
  save(@Param('id') id: string, @Body() body: SaveDeliveryFieldsDto, @Req() req: Request) {
    return this.fields.save(id, body, req.userContext.userId, req.userContext.roles ?? []);
  }

  @Get('tickets/:id/field-options')
  @Header('Cache-Control', 'private, no-store')
  fieldOptions(@Param('id') id: string, @Req() req: Request) {
    return this.fields.fieldOptions(id, req.userContext.userId, req.userContext.roles ?? []);
  }

  @Put('tickets/:id/construction-provider')
  async transferConstruction(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() req: Request,
  ) {
    const manages = !!req.userContext.roles?.some(role => ['aiservice_admin', 'delivery_manager'].includes(role));
    if (!manages) {
      const actorStaffId = await this.permission.resolveStaffIdByUserId(req.userContext.userId);
      const actor = actorStaffId
        ? await this.permission.staffType(actorStaffId)
        : null;
      if (actor === 'provider_engineer') {
        throw new ForbiddenException('外部服务商不可转派施工任务');
      }
      const perms = await this.permission.permissionsForStaff(actorStaffId, req.userContext.roles);
      if (!perms.has('delivery_construction:transfer')) {
        throw new ForbiddenException('仅管理员或具备施工工单转派权限的人员可转派');
      }
    }
    return this.providerAssignments.assignFromBackend(
      id,
      body,
      req.userContext.userId,
      req.userContext.roles ?? [],
    );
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
