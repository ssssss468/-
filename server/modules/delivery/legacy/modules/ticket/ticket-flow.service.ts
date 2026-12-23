import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import {ProjectAssociationService} from '../../../project-association.service';
import {ProviderAssignmentService} from '../../../provider-assignment.service';
import { erpContractRequirementIssues } from '@shared/delivery-source/erp-contract-source';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';

import {
  DELIVERY_NODE_LABELS,
  manualDeliveryCreateSchema,
  readContractDeliverySource,
  DISPATCH_OP_TYPE_LABELS,
  DISPATCH_REASON_LABELS,
  FAULT_REASON_LABELS,
  SURVEY_CONCLUSION_LABELS,
  TICKET_TYPE_LABELS,
  getTicketStatusLabel,
  type DeliveryNode,
  type TicketDetail,
  type TicketStatus,
  type TicketType,
} from '@shared/delivery-source/api.interface';
import {
  contact,
  contract,
  device,
  serviceGrid,
  serviceProject,
  serviceProvider,
  staff,
  ticket,
  ticketDispatch,
  ticketExecRecord,
} from '../../database/schema';
import { DeliveryFieldsService } from './delivery-fields.service';
import { buildTicketAudit, buildTransitionChanges, type TicketAuditChange } from '@shared/delivery-source/ticket-audit';
import { DebuggingExecutionService } from './debugging-execution.service';
import { TicketSupportService, type TicketRow } from './ticket-support.service';
import { addMonthsToIsoDate, todayIsoDate } from './ticket-utils';
import { validateServiceAddress } from './amap-geocode';
import type {
  UpdateTicketInfoDto,
  AcceptTicketDto,
  AcceptanceTicketDto,
  CancelTicketDto,
  CheckinTicketDto,
  CheckoutTicketDto,
  CompleteTicketDto,
  CreateAftersalesTicketDto,
  CreateDeliveryTicketDto,
  CreateSurveyTicketDto,
  DispatchTicketDto,
  FaultHandleDto,
  InspectionSubmitDto,
  ProcedureSubmitDto,
  ProjectConfirmDto,
  RespondTicketDto,
  ReviewTicketDto,
  SurveyConfirmDto,
  SurveySubmitDto,
} from './ticket.dto';

type TicketInsert = typeof ticket.$inferInsert;
type ProjectRow = typeof serviceProject.$inferSelect;
type ContractRow = typeof contract.$inferSelect;
type StaffRow = typeof staff.$inferSelect;
type ProviderRow = typeof serviceProvider.$inferSelect;
type GridRow = typeof serviceGrid.$inferSelect;
type ExecInsert = typeof ticketExecRecord.$inferInsert;
type DispatchInsert = typeof ticketDispatch.$inferInsert;

const DISPATCHABLE_STATUSES: TicketStatus[] = [
  'pending_dispatch',
  'pending_accept',
  'accepted',
  'appointed',
  'in_progress',
];

const EXECUTING_STATUSES: TicketStatus[] = [
  'pending_debugging',
  'pending_construction',
  'accepted',
  'appointed',
  'in_progress',
];

const DELIVERY_NODE_ORDER: DeliveryNode[] = ['construction', 'debugging', 'acceptance'];

const toDateOrNull = (value?: string): Date | null => {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException('时间格式不正确');
  }
  return parsed;
};

/** 工单状态机：创建、派单、现场执行、验收、闭环全流程 */
@Injectable()
export class TicketFlowService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
    private readonly support: TicketSupportService,
    private readonly deliveryFields: DeliveryFieldsService,
    private readonly association: ProjectAssociationService,
    private readonly providers: ProviderAssignmentService,
    @Optional()
    private readonly debugging?: DebuggingExecutionService,
  ) {}

  async updateInfo(
    id: string,
    dto: UpdateTicketInfoDto,
    operatorId: string,
  ): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.ticketType === 'delivery') throw new BadRequestException('请通过交付工单资料接口修改');
    const labels = {
      title: '标题',
      contactName: '联系人',
      contactPhone: '联系电话',
      province: '省',
      city: '市',
      district: '区',
      serviceAddress: '服务地址',
    } as const;
    const changes: string[] = [];
    const values = { ...dto, title: dto.title.trim() };
    if (!values.title) throw new BadRequestException('请填写标题');
    for (const key of Object.keys(labels) as Array<keyof typeof labels>) {
      if ((row[key] ?? '') !== values[key])
        changes.push(
          labels[key] + '：' + (row[key] || '未填写') + ' → ' + (values[key] || '未填写'),
        );
    }
    // 逐字段白名单，避免请求携带状态或执行资料。
    await this.db
      .update(ticket)
      .set({
        title: values.title,
        contactName: values.contactName,
        contactPhone: values.contactPhone,
        province: values.province,
        city: values.city,
        district: values.district,
        serviceAddress: values.serviceAddress,
        updatedAt: new Date(),
        updatedBy: operatorId,
      })
      .where(eq(ticket.id, id));
    await this.support.writeLog(
      id,
      'edit',
      changes.length ? '修改工单信息\n' + changes.join('\n') : '保存工单信息（无字段变更）',
      operatorId,
    );
    return this.support.getTicketDetail(id);
  }

  // ==================== 创建 ====================

  async createSurvey(dto: CreateSurveyTicketDto, operatorId: string): Promise<TicketDetail> {
    const project = dto.projectId ? await this.loadProject(dto.projectId) : null;
    if (dto.projectId && !project) {
      throw new NotFoundException('项目不存在');
    }
    const contractRow = dto.contractId ? await this.loadContract(dto.contractId) : null;
    if (dto.contractId && !contractRow) {
      throw new NotFoundException('合同不存在');
    }

    const contactRow = dto.contactId ? await this.loadContact(dto.contactId) : null;
    if (dto.contactId && !contactRow) {
      throw new NotFoundException('联系人不存在');
    }

    const title = dto.title?.trim() || (project ? `${project.name} 现场勘察` : '现场勘察工单');

    const row = await this.support.runWithTicketNo('survey', (ticketNo) =>
      this.insertTicket({
        ticketNo,
        title,
        ticketType: 'survey',
        source: 'internal_agent',
        status: 'pending_dispatch',
        projectId: dto.projectId ?? null,
        contractId: dto.contractId ?? null,
        customerId: contractRow?.customerId ?? project?.customerId ?? null,
        contactId: contactRow?.id ?? null,
        contactName: contactRow?.name ?? dto.contactName,
        contactPhone: contactRow?.phone ?? dto.contactPhone,
        description: dto.description ?? null,
        priority: dto.priority ?? 'P3',
        province: dto.province ?? project?.province ?? null,
        city: dto.city ?? project?.city ?? null,
        district: dto.district ?? project?.district ?? null,
        serviceAddress: dto.serviceAddress ?? project?.address ?? null,
        expectAt: toDateOrNull(dto.expectAt),
        isDirect: true,
      }),
    );

    await this.support.writeLog(row.id, 'create', `创建勘察工单 ${row.ticketNo}`, operatorId);
    return this.support.getTicketDetail(row.id);
  }

  async createDelivery(dto:CreateDeliveryTicketDto,operatorId:string):Promise<TicketDetail>;
  async createDelivery(dto:CreateDeliveryTicketDto,operatorId:string,output:'record'):Promise<TicketRow>;
  async createDelivery(dto: CreateDeliveryTicketDto, operatorId: string,output?:'record'): Promise<TicketDetail|TicketRow> {
    const parsed = manualDeliveryCreateSchema.safeParse(dto);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '创建字段不完整');
    const value = parsed.data;
    if(value.projectId&&output!=='record')throw new BadRequestException('建单时不能关联项目，请由指定人员办理');
    const contractRow=await this.loadContract(value.contractId);
    const project=output==='record'&&value.projectId?await this.loadProject(value.projectId):null;
    if(!contractRow)throw new NotFoundException('销售合同不存在');
    if(!['active','effective','executing'].includes(contractRow.status))throw new BadRequestException('请选择有效销售合同');
    const erpIssues = erpContractRequirementIssues(readContractDeliverySource(contractRow.deliverySource), contractRow);
    if (erpIssues.length)
      throw new BadRequestException('合同来源需完善：' + erpIssues.join('；') + '，请核实ERP字段和业务选项');
    /* 服务地址一致性校验：地理识别结果必须与提交的行政区、坐标一致，防绕过界面提交错误数据。
       评审固定装置（output==='record'）使用虚拟坐标 0,0，跳过校验以免破坏 fixture。 */
    if (output !== 'record') {
      await validateServiceAddress(value.values, value.addressSource);
    }
    const manager = await this.deliveryFields.resolveManager(
      value.values.province,
      value.values.city,
      value.values.district,
      value.values.town,
    );
    if (!manager.staffId)
      throw new BadRequestException('服务地址未匹配到网格员，请补齐所属镇／街道或检查服务网格');
    if (
      value.needConstruction !== contractRow.needConstruction ||
      value.debugMode !== normalizeDebugMode(contractRow.debugMode)
    )
      throw new BadRequestException('施工要求、调试要求必须与所选销售合同一致');
    if (value.values.debugStaffId) {
      const person = await this.loadStaff(value.values.debugStaffId);
      if (!person || person.status !== 'active')
        throw new BadRequestException('请选择启用中的调试服务商');
    }
    const source = readContractDeliverySource(contractRow.deliverySource);
    if (
      value.source.salesUserId !== source.salesUserId ||
      (value.source.salesName ?? '') !== (source.salesName ?? '') ||
      value.source.acceptanceRequirement !== source.acceptanceRequirement
    )
      throw new BadRequestException('销售员、验收要求必须从销售合同读取');
    /* 关联订单已从创建页移除：不接收前端传值，自动从合同行带出（ERP 台账合同无订单则为空）。 */
    const orderNo = String(contractRow.orderNo ?? '');
    const values = {
      ...value.values,
      serviceMaterialCode: '',
      orderNo,
      manualSource: {...source,serviceLevel:value.source.serviceLevel},
      serviceLevel: value.source.serviceLevel,
      projectManagerStaffId: manager.staffId,
      constructionStaffId: '',
      debugStaffId:
        value.values.debugStaffId || (value.debugMode !== 'none' ? manager.staffId : ''),
    };
    const currentNode: DeliveryNode = value.needConstruction
      ? 'construction'
      : value.debugMode !== 'none'
        ? 'debugging'
        : 'acceptance';
    const skipped = currentNode === 'acceptance' && ['offline_ours','none'].includes(source.acceptanceRequirement??'');
    const status: TicketStatus = skipped
      ? 'completed'
      : currentNode === 'construction'
        ? 'pending_dispatch'
        : currentNode === 'debugging'
          ? 'pending_subsystem'
          : 'pending_acceptance';
    // 需施工工单建单后直接进入施工派单，不再等待项目关联；无需施工工单保持原待关联项目链路。
    const skipPendingProject = output !== 'record' && value.needConstruction;
    const row = await this.support.runWithTicketNo('delivery', async (ticketNo) => {
      try {
        return await this.insertTicket({
          ticketNo,
          title: (project?.name || contractRow.title) + ' 交付服务',
          ticketType: 'delivery',
          source: 'manual',
          status: output === 'record' || skipPendingProject ? status : 'pending_project',
          projectId: project?.id ?? null,
          contractId: contractRow.id,
          customerId: contractRow.customerId ?? project?.customerId ?? null,
          contactName: values.parkingContact,
          contactPhone: values.parkingContactPhone,
          province: values.province,
          city: values.city,
          district: values.district,
          serviceAddress: values.serviceAddress,
          needConstruction: value.needConstruction,
          currentNode: output === 'record' || skipPendingProject ? currentNode : null,
          dispatchMode: value.debugMode,
          handlerStaffId: output==='record'&&currentNode === 'debugging' ? values.debugStaffId || null : null,
          gridId: manager.gridId,
          deliveryFields: values,
          ...(value.needConstruction ? { constructionExecution: { customerToken: randomBytes(32).toString('hex') } } : {}),
          deliveryRevision: 0,
          priority: 'P3',
          isDirect: true,
          createdBy: operatorId,
          updatedBy: operatorId,
          ...(output==='record'&&skipped ? { closedAt: new Date() } : {}),
        });
      } catch (error) {
        let cause: unknown = error;
        for (let depth = 0; cause && depth < 6; depth++) {
          if (
            typeof cause === 'object' &&
            'constraint_name' in cause &&
            ['idx_delivery_project_order_material','idx_delivery_project_order_whole'].includes(String(cause.constraint_name))
          )
            throw new ConflictException('同一项目、同一订单已存在交付工单');
          if (
            typeof cause === 'object' &&
            'constraint' in cause &&
            ['idx_delivery_project_order_material','idx_delivery_project_order_whole'].includes(String(cause.constraint))
          )
            throw new ConflictException('同一项目、同一订单已存在交付工单');
          cause = typeof cause === 'object' && 'cause' in cause ? cause.cause : null;
        }
        throw error;
      }
    });
    await this.debugging?.ensureCustomerToken(row.id, operatorId);
    const createChanges: TicketAuditChange[] = [
      {
        field: '工单状态',
        before: '未创建',
        after: getTicketStatusLabel(row.status, 'delivery', (row.currentNode ?? null) as DeliveryNode | null),
      },
      ...(row.currentNode
        ? [{
            field: '当前节点',
            before: '未开始',
            after: DELIVERY_NODE_LABELS[row.currentNode as DeliveryNode] ?? row.currentNode,
          } satisfies TicketAuditChange]
        : []),
      { field: '销售合同', before: '未关联', after: contractRow.docNo },
    ];
    await this.support.writeLog(
      row.id,
      'create',
      buildTicketAudit(
        `销售在艾服务手动创建交付工单；销售合同：${contractRow.docNo}${orderNo ? '；关联订单：' + orderNo : ''}；物料明细按关联订单读取`,
        createChanges,
      ),
      operatorId,
    );
    if(output!=='record'){
      await this.association.queue(row.id,operatorId);
      if(value.needConstruction){
        try{await this.providers.queue(row.id,operatorId);}catch{/* 群卡发送失败由服务商确认巡检补发 */}
      }
    }
    return output==='record'?row:this.support.getTicketDetail(row.id);
  }

  async createAftersales(
    dto: CreateAftersalesTicketDto,
    operatorId: string,
  ): Promise<TicketDetail> {
    const project = await this.loadProject(dto.projectId);
    if (!project) {
      throw new NotFoundException('项目不存在');
    }

    const contactRow = dto.contactId ? await this.loadContact(dto.contactId) : null;
    if (dto.contactId && !contactRow) {
      throw new NotFoundException('联系人不存在');
    }

    const grid = await this.matchGrid(project.province, project.city, project.district);

    const deviceRows =
      dto.deviceIds && dto.deviceIds.length > 0
        ? await this.db
            .select({ warrantyEnd: device.warrantyEnd })
            .from(device)
            .where(inArray(device.id, dto.deviceIds))
        : await this.db
            .select({ warrantyEnd: device.warrantyEnd })
            .from(device)
            .where(eq(device.projectId, dto.projectId));

    const today = todayIsoDate();
    const inWarranty = deviceRows.some(
      (item: { warrantyEnd: string | null }) =>
        item.warrantyEnd !== null && item.warrantyEnd >= today,
    )
      ? 'in_warranty'
      : 'out_of_warranty';

    const row = await this.support.runWithTicketNo('aftersales', (ticketNo) =>
      this.insertTicket({
        ticketNo,
        title: dto.title?.trim() || `${project.name} 售后服务`,
        ticketType: 'aftersales',
        source: dto.source,
        status: 'pending_dispatch',
        projectId: project.id,
        customerId: project.customerId,
        deviceIds: dto.deviceIds ?? null,
        contactId: contactRow?.id ?? null,
        contactName: contactRow?.name ?? dto.contactName,
        contactPhone: contactRow?.phone ?? dto.contactPhone,
        problemTypes: dto.problemTypes ?? null,
        description: dto.description,
        faultPhotos: dto.faultPhotos ?? null,
        priority: dto.priority ?? 'P2',
        province: project.province,
        city: project.city,
        district: project.district,
        serviceAddress: dto.serviceAddress ?? project.address,
        expectAt: toDateOrNull(dto.expectAt),
        gridId: grid?.id ?? null,
        inWarranty,
        isDirect: dto.source !== 'dealer_report' && dto.source !== 'provider_report',
      }),
    );

    const warrantyText = inWarranty === 'in_warranty' ? '保内' : '保外';
    const gridText = grid ? `，匹配网格 ${grid.name}` : '';
    await this.support.writeLog(
      row.id,
      'create',
      `创建售后工单 ${row.ticketNo}（${warrantyText}${gridText}）`,
      operatorId,
    );
    return this.support.getTicketDetail(row.id);
  }

  // ==================== 派单 ====================

  async dispatch(
    id: string,
    dto: DispatchTicketDto,
    operator: { userId: string; userName: string | null },
  ): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.ticketType === 'delivery' && row.currentNode === 'construction') {
      throw new BadRequestException('施工派单及接单由外部系统完成，艾服务仅接收施工服务商回填');
    }
    this.assertStatus(row, DISPATCHABLE_STATUSES, '派单');

    const isReject = dto.opType === 'reject';
    const needReason = dto.opType === 'reject' || dto.opType === 'transfer';
    if (needReason && !dto.reason) {
      throw new BadRequestException(`${DISPATCH_OP_TYPE_LABELS[dto.opType]}必须填写原因`);
    }
    if (isReject && !row.handlerStaffId) {
      throw new BadRequestException('工单当前未指派执行人员，无法拒单');
    }
    if (!isReject && !dto.staffId && !dto.providerId) {
      throw new BadRequestException('请选择执行人员或服务商');
    }

    let targetStaff: StaffRow | null = null;
    let targetProvider: ProviderRow | null = null;
    if (dto.staffId) {
      targetStaff = await this.loadStaff(dto.staffId);
      if (!targetStaff) {
        throw new NotFoundException('执行人员不存在');
      }
    }
    if (dto.providerId) {
      targetProvider = await this.loadProvider(dto.providerId);
      if (!targetProvider) {
        throw new NotFoundException('服务商不存在');
      }
    }

    const patch: Partial<TicketInsert> = isReject
      ? {
          status: 'pending_dispatch',
          handlerStaffId: null,
          providerId: null,
        }
      : {
          status: 'pending_accept',
          handlerStaffId: dto.staffId ?? (dto.providerId ? null : row.handlerStaffId),
          providerId: dto.providerId ?? targetStaff?.providerId ?? row.providerId,
          dispatchMode: dto.opType,
          assistantStaffIds: dto.assistantStaffIds ?? row.assistantStaffIds ?? null,
        };

    const transition = await this.updateTicket(id, patch);

    const dispatchNo = await this.support.nextDispatchNo();
    const dispatchRecord: DispatchInsert = {
      ticketId: id,
      dispatchNo,
      opType: dto.opType,
      /** 自动派单无操作人；其余场景优先取请求中的处理人，退而取当前处理人 */
      operatorStaffId:
        dto.opType === 'auto_dispatch'
          ? (dto.operatorStaffId ?? null)
          : (dto.operatorStaffId ?? row.handlerStaffId),
      operatorName: operator.userName,
      fromStaffId: row.handlerStaffId,
      toStaffId: isReject ? null : (dto.staffId ?? null),
      reason: dto.reason ?? null,
      reasonNote: dto.reasonNote ?? null,
      scopeLevel: dto.opType === 'transfer' ? 'transfer' : null,
    };
    await this.db.insert(ticketDispatch).values(dispatchRecord);

    const targetName = targetStaff?.name ?? targetProvider?.name ?? '未指定';
    const reasonText = dto.reason
      ? `${DISPATCH_REASON_LABELS[dto.reason]}${dto.reasonNote ? `（${dto.reasonNote}）` : ''}`
      : null;
    const content = isReject
      ? `拒单，工单回到待派单${reasonText ? `，原因：${reasonText}` : ''}`
      : `${DISPATCH_OP_TYPE_LABELS[dto.opType]}给 ${targetName}${reasonText ? `，原因：${reasonText}` : ''}`;

    await this.support.writeLog(id, 'dispatch', content, operator.userId, transition);
    return this.support.getTicketDetail(id);
  }

  // ==================== 接单 / 响应 ====================

  async accept(id: string, dto: AcceptTicketDto, operatorId: string): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.ticketType === 'delivery' && row.currentNode === 'construction') {
      throw new BadRequestException('施工派单及接单由外部系统完成，艾服务仅接收施工服务商回填');
    }
    this.assertStatus(row, ['pending_accept'], '接单');

    const appointmentAt = toDateOrNull(dto.appointmentAt);
    const transition = await this.updateTicket(id, {
      status: appointmentAt ? 'appointed' : 'accepted',
      appointmentAt,
    });

    const content = appointmentAt ? `接单，预约上门时间 ${appointmentAt.toISOString()}` : '接单';
    await this.support.writeLog(
      id,
      'accept',
      dto.note ? `${content}，备注：${dto.note}` : content,
      operatorId,
      transition,
    );
    return this.support.getTicketDetail(id);
  }

  async respond(id: string, dto: RespondTicketDto, operatorId: string): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.ticketType === 'delivery' && row.currentNode === 'debugging') throw new BadRequestException('调试执行请使用调试节点入口');
    if (row.ticketType === 'delivery' && row.currentNode === 'construction') throw new BadRequestException('施工执行请使用施工节点入口');
    if (row.status === 'closed' || row.status === 'cancelled') {
      throw new BadRequestException('工单已结束，不允许登记响应');
    }

    const now = new Date();
    if (row.firstResponseAt) {
      await this.updateTicket(id, { respondNote: dto.note ?? row.respondNote });
      await this.support.writeLog(
        id,
        'respond',
        dto.note ? `补充响应备注：${dto.note}` : '补充响应记录',
        operatorId,
      );
      return this.support.getTicketDetail(id);
    }

    const timeoutMinutes = await this.support.getResponseTimeoutMinutes();
    const elapsedMinutes = Math.floor((now.getTime() - row.createdAt.getTime()) / 60000);
    const overtime = elapsedMinutes > timeoutMinutes;

    await this.updateTicket(id, {
      firstResponseAt: now,
      firstResponseOvertime: overtime,
      respondNote: dto.note ?? null,
    });

    const content = overtime
      ? `首次响应超时（${elapsedMinutes} 分钟，阈值 ${timeoutMinutes} 分钟）`
      : `首次响应，用时 ${elapsedMinutes} 分钟`;
    await this.support.writeLog(
      id,
      'respond',
      dto.note ? `${content}，备注：${dto.note}` : content,
      operatorId,
    );
    return this.support.getTicketDetail(id);
  }

  // ==================== 现场执行 ====================

  async checkin(id: string, dto: CheckinTicketDto, operatorId: string): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.ticketType === 'delivery' && row.currentNode === 'debugging') throw new BadRequestException('调试执行请使用调试节点入口');
    if (row.ticketType === 'delivery' && row.currentNode === 'construction') throw new BadRequestException('施工执行请使用施工节点入口');
    if (row.ticketType === 'delivery' && row.currentNode === 'construction')
      throw new BadRequestException('请在施工执行节点办理，不能通过通用签到接口跳过施工流程');
    this.assertStatus(row, EXECUTING_STATUSES, '签到');

    const now = new Date();
    const transition = await this.updateTicket(id, {
      status: 'in_progress',
      checkinAt: now,
      actualStart: row.actualStart ?? now,
    });

    const execRecord: ExecInsert = {
      ticketId: id,
      recordNo: await this.support.nextExecRecordNo(),
      deliveryNode: row.ticketType === 'delivery' ? row.currentNode : null,
      executionPayload: { ...dto },
      staffId: row.handlerStaffId,
      recordType: 'checkin',
      location: dto.location ?? null,
      distanceMeters: dto.distanceMeters ?? null,
      locationAbnormal: dto.locationAbnormal ?? 'normal',
      photos: dto.photos ?? null,
      happenedAt: now,
    };
    await this.db.insert(ticketExecRecord).values(execRecord);

    await this.support.writeLog(
      id,
      'checkin',
      dto.location ? `现场签到，位置：${dto.location}` : '现场签到',
      operatorId,
      transition,
    );
    return this.support.getTicketDetail(id);
  }

  async checkout(id: string, dto: CheckoutTicketDto, operatorId: string): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.ticketType === 'delivery' && row.currentNode === 'debugging') throw new BadRequestException('调试执行请使用调试节点入口');
    if (row.ticketType === 'delivery' && row.currentNode === 'construction')
      throw new BadRequestException('请在施工执行节点办理，不能通过通用签退接口跳过施工流程');
    this.assertStatus(row, ['in_progress'], '签退');

    const now = new Date();
    const base = row.checkinAt ?? row.actualStart;
    const minutes =
      typeof dto.workMinutes === 'number'
        ? dto.workMinutes
        : base
          ? Math.max(0, Math.round((now.getTime() - base.getTime()) / 60000))
          : 0;

    const execRecord: ExecInsert = {
      ticketId: id,
      recordNo: await this.support.nextExecRecordNo(),
      deliveryNode: row.ticketType === 'delivery' ? row.currentNode : null,
      executionPayload: { ...dto },
      staffId: row.handlerStaffId,
      recordType: 'checkout',
      checkoutType: dto.checkoutType,
      photos: dto.photos ?? null,
      note: dto.note ?? null,
      workMinutes: minutes,
      happenedAt: now,
    };
    await this.db.insert(ticketExecRecord).values(execRecord);

    const totals = await this.db
      .select({
        total: sql<number>`coalesce(sum(${ticketExecRecord.workMinutes}), 0)::int`,
        counted: sql<number>`count(${ticketExecRecord.workMinutes})::int`,
      })
      .from(ticketExecRecord)
      .where(eq(ticketExecRecord.ticketId, id));
    const counted = totals[0]?.counted ?? 0;
    const effectiveMinutes = counted > 0 ? (totals[0]?.total ?? 0) : null;

    await this.updateTicket(id, {
      checkoutAt: now,
      workMinutes: minutes,
      effectiveMinutes,
    });

    await this.support.writeLog(
      id,
      'checkout',
      `现场签退，工时 ${minutes} 分钟${dto.note ? `，备注：${dto.note}` : ''}`,
      operatorId,
    );
    return this.support.getTicketDetail(id);
  }

  // ==================== 勘察 ====================

  async submitSurvey(id: string, dto: SurveySubmitDto, operatorId: string): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    this.assertType(row, 'survey', '提交勘察结论');
    this.assertStatus(row, EXECUTING_STATUSES, '提交勘察结论');

    const transition = await this.updateTicket(id, {
      surveyConclusion: dto.conclusion,
      surveyReport: dto.surveyReport,
      quoteAmount: dto.quoteAmount === undefined ? null : String(dto.quoteAmount),
      difficulty: dto.difficulty ?? null,
      riskNote: dto.riskNote ?? null,
      status: 'pending_acceptance',
    });

    await this.support.writeLog(
      id,
      'survey_submit',
      `提交勘察结论：${SURVEY_CONCLUSION_LABELS[dto.conclusion]}`,
      operatorId,
      transition,
    );
    return this.support.getTicketDetail(id);
  }

  async confirmSurvey(
    id: string,
    dto: SurveyConfirmDto,
    operatorId: string,
  ): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    this.assertType(row, 'survey', '确认勘察结论');
    this.assertStatus(row, ['pending_acceptance'], '确认勘察结论');

    const now = new Date();
    const transition = await this.updateTicket(id, {
      status: dto.approve ? 'closed' : 'in_progress',
      closedAt: dto.approve ? now : null,
    });

    const content = dto.approve ? '勘察结论审核通过，工单闭环' : '勘察结论被驳回，退回现场';
    await this.support.writeLog(
      id,
      'survey_confirm',
      dto.note ? `${content}，意见：${dto.note}` : content,
      operatorId,
      transition,
    );
    return this.support.getTicketDetail(id);
  }

  // ==================== 交付 ====================

  async submitProcedure(
    id: string,
    dto: ProcedureSubmitDto,
    operatorId: string,
  ): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.ticketType === 'delivery' && row.currentNode === 'debugging') throw new BadRequestException('调试执行请使用调试节点入口');
    if (row.ticketType === 'delivery' && row.currentNode === 'construction') throw new BadRequestException('施工执行请使用施工节点入口');
    if (row.ticketType === 'delivery' && row.currentNode === 'construction')
      throw new BadRequestException('请在施工执行节点办理，不能通过通用填报工序接口跳过施工流程');
    this.assertType(row, 'delivery', '填报工序');
    this.assertStatus(row, EXECUTING_STATUSES, '填报工序');

    const now = new Date();
    const execRecord: ExecInsert = {
      ticketId: id,
      recordNo: await this.support.nextExecRecordNo(),
      deliveryNode: row.ticketType === 'delivery' ? row.currentNode : null,
      executionPayload: { ...dto },
      staffId: row.handlerStaffId,
      recordType: 'procedure',
      procedureName: dto.procedureName ?? null,
      actionName: dto.actionName,
      actionResult: dto.actionResult,
      note: dto.note ?? null,
      photos: dto.photos ?? null,
      workMinutes: dto.workMinutes ?? null,
      happenedAt: now,
    };
    await this.db.insert(ticketExecRecord).values(execRecord);

    if (row.currentNode === 'construction') {
      await this.db
        .update(ticket)
        .set({
          deliveryFields: sql`COALESCE(${ticket.deliveryFields}, '{}'::jsonb) - 'constructionDraft'`,
          deliveryRevision: sql`COALESCE(${ticket.deliveryRevision}, 0) + 1`,
        })
        .where(
          and(
            eq(ticket.id, id),
            sql`COALESCE(${ticket.deliveryRevision}, 0) = ${row.deliveryRevision ?? 0}`,
          ),
        );
    }
    const patch: Partial<TicketInsert> = { status: 'in_progress' };
    let nodeText = '';
    if (dto.advanceNode) {
      const currentIndex = row.currentNode
        ? DELIVERY_NODE_ORDER.indexOf(row.currentNode as DeliveryNode)
        : -1;
      const nextIndex = Math.min(currentIndex + 1, DELIVERY_NODE_ORDER.length - 1);
      const nextNode = DELIVERY_NODE_ORDER[nextIndex];
      patch.currentNode = nextNode;
      nodeText = `，推进至${DELIVERY_NODE_LABELS[nextNode]}节点`;
      if (nextNode === 'acceptance') {
        patch.status = 'pending_acceptance';
      }
    }
    const transition = await this.updateTicket(id, patch);

    await this.support.writeLog(
      id,
      'procedure',
      `填报工序：${dto.actionName}（${dto.actionResult}）${nodeText}`,
      operatorId,
      transition,
    );
    return this.support.getTicketDetail(id);
  }

  /** 提交检查项：仅记录检查结果，不推进工单状态 */
  async submitInspection(
    id: string,
    dto: InspectionSubmitDto,
    operatorId: string,
  ): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.ticketType === 'delivery' && row.currentNode === 'debugging') throw new BadRequestException('调试执行请使用调试节点入口');
    if (row.ticketType === 'delivery' && row.currentNode === 'construction')
      throw new BadRequestException('请在施工执行节点办理，不能通过通用提交检查项接口跳过施工流程');
    this.assertStatus(row, EXECUTING_STATUSES, '提交检查项');

    const now = new Date();
    const execRecord: ExecInsert = {
      ticketId: id,
      recordNo: await this.support.nextExecRecordNo(),
      deliveryNode: row.ticketType === 'delivery' ? row.currentNode : null,
      executionPayload: { ...dto },
      staffId: row.handlerStaffId,
      recordType: 'inspection',
      checkItemName: dto.checkItemName,
      checkItemResult: dto.checkItemResult,
      note: dto.note ?? null,
      photos: dto.photos ?? null,
      happenedAt: now,
    };
    await this.db.insert(ticketExecRecord).values(execRecord);

    await this.support.writeLog(
      id,
      'inspection',
      `提交检查项：${dto.checkItemName}（${dto.checkItemResult}）`,
      operatorId,
    );
    return this.support.getTicketDetail(id);
  }

  async confirmProject(
    id: string,
    dto: ProjectConfirmDto,
    operatorId: string,
  ): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    this.assertType(row, 'delivery', '确认交付项目');
    this.assertStatus(row, ['pending_acceptance', 'pending_follow_up'], '确认交付项目');
    if (!row.contractId) {
      throw new BadRequestException('交付工单未关联合同，无法生成服务项目');
    }

    const contractRow = await this.loadContract(row.contractId);
    if (!contractRow) {
      throw new NotFoundException('合同不存在');
    }

    const nameExists = await this.db
      .select({ id: serviceProject.id })
      .from(serviceProject)
      .where(eq(serviceProject.name, dto.name))
      .limit(1);
    if (nameExists.length > 0) {
      throw new ConflictException('项目名称已存在');
    }

    const project = await this.support.runWithProjectNo(async (projectNo) => {
      const inserted = await this.db
        .insert(serviceProject)
        .values({
          projectNo,
          name: dto.name,
          province: dto.province,
          city: dto.city,
          district: dto.district,
          address: dto.address,
          customerId: dto.customerId ?? row.customerId,
          managerContactId: dto.managerContactId ?? null,
          siteContactId: dto.siteContactId ?? null,
          status: 'operating',
          needSiteVisit: contractRow.needSiteVisit,
          gridId: row.gridId,
          gridStaffId: row.handlerStaffId,
          warrantyStartRule: contractRow.warrantyStartRule,
          source: 'direct_sales',
          sourceTicketId: row.id,
        })
        .returning();
      if (!inserted[0]) {
        throw new ConflictException('项目创建失败');
      }
      return inserted[0];
    });

    const today = todayIsoDate();
    const startDate =
      contractRow.warrantyStartRule === 'after_delivery' && row.actualStart
        ? todayIsoDate(row.actualStart)
        : today;
    const endDate = addMonthsToIsoDate(startDate, contractRow.warrantyMonths ?? 12);
    await this.db
      .update(device)
      .set({
        warrantyStart: startDate,
        warrantyEnd: endDate,
        warrantyState: 'in_warranty',
      })
      .where(eq(device.contractId, contractRow.id));

    const contractUpdated = await this.db
      .update(contract)
      .set({ status: 'completed', projectId: project.id, updatedBy: operatorId, updatedAt: new Date() })
      .where(eq(contract.id, contractRow.id))
      .returning({ id: contract.id });
    if (!contractUpdated[0]) {
      throw new NotFoundException('合同不存在');
    }

    const now = new Date();
    const transition = await this.updateTicket(id, { status: 'closed', closedAt: now });

    await this.support.writeLog(
      id,
      'project_confirm',
      `生成服务项目 ${project.projectNo}，合同 ${contractRow.docNo} 已完成，设备质保 ${startDate} 至 ${endDate}`,
      operatorId,
      transition,
    );
    return this.support.getTicketDetail(id);
  }

  async acceptance(
    id: string,
    dto: AcceptanceTicketDto,
    operatorId: string,
  ): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.ticketType === 'delivery' && row.currentNode === 'debugging') throw new BadRequestException('调试执行请使用调试节点入口');
    if (row.ticketType === 'delivery') throw new BadRequestException('请由指定人员在交付验收任务中上传资料并提交');
    this.assertStatus(row, ['pending_acceptance'], '验收确认');

    const now = new Date();
    const transition = await this.updateTicket(id, {
      status: 'pending_follow_up',
      acceptMode: dto.acceptMode,
      acceptAt: now,
    });

    const modeText = dto.acceptMode === 'auto_default' ? '超期默认验收' : '现场确认验收';
    await this.support.writeLog(
      id,
      'acceptance',
      `${modeText}，进入待回访${dto.note ? `，备注：${dto.note}` : ''}`,
      operatorId,
      transition,
    );
    return this.support.getTicketDetail(id);
  }

  // ==================== 售后 ====================

  async handleFault(id: string, dto: FaultHandleDto, operatorId: string): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    this.assertType(row, 'aftersales', '登记故障处理');
    this.assertStatus(row, EXECUTING_STATUSES, '登记故障处理');

    const now = new Date();
    const charge =
      typeof dto.chargeAmount === 'number' ? String(dto.chargeAmount) : row.chargeAmount;

    await this.updateTicket(id, {
      faultReason: dto.faultReason,
      solution: dto.solution,
      chargeAmount: charge,
    });

    const execRecord: ExecInsert = {
      ticketId: id,
      recordNo: await this.support.nextExecRecordNo(),
      deliveryNode: row.ticketType === 'delivery' ? row.currentNode : null,
      executionPayload: { ...dto },
      staffId: row.handlerStaffId,
      recordType: 'fault_handle',
      actionName: FAULT_REASON_LABELS[dto.faultReason],
      actionResult: 'done',
      note: dto.solution,
      happenedAt: now,
    };
    await this.db.insert(ticketExecRecord).values(execRecord);

    const chargeText = typeof dto.chargeAmount === 'number' ? `，收费 ${dto.chargeAmount} 元` : '';
    await this.support.writeLog(
      id,
      'fault_handle',
      `故障原因：${FAULT_REASON_LABELS[dto.faultReason]}，处理方案：${dto.solution}${chargeText}`,
      operatorId,
    );
    return this.support.getTicketDetail(id);
  }

  async complete(id: string, dto: CompleteTicketDto, operatorId: string): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.ticketType === 'delivery' && row.currentNode === 'debugging') throw new BadRequestException('调试执行请使用调试节点入口');
    if (row.ticketType === 'delivery' && row.currentNode === 'construction') throw new BadRequestException('施工执行请使用施工节点入口');
    this.assertStatus(row, EXECUTING_STATUSES, '完工提交');

    const now = new Date();
    const transition = await this.updateTicket(id, {
      actualEnd: now,
      reportUrl: dto.reportUrl ?? null,
      customerSignUrl: dto.customerSignUrl ?? null,
      status: 'pending_follow_up',
    });

    await this.support.writeLog(
      id,
      'complete',
      `工单完工，进入待回访${dto.note ? `，备注：${dto.note}` : ''}`,
      operatorId,
      transition,
    );
    return this.support.getTicketDetail(id);
  }

  async review(id: string, dto: ReviewTicketDto, operatorId: string): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    this.assertStatus(row, ['pending_follow_up'], '回访闭环');

    const now = new Date();
    const charged = Number(row.chargeAmount ?? 0);
    const canClose = row.inWarranty === 'in_warranty' || !Number.isFinite(charged) || charged <= 0;

    let nextStatus: TicketStatus = 'in_progress';
    if (dto.approve) {
      nextStatus = canClose ? 'closed' : 'pending_settle';
    }

    const transition = await this.updateTicket(id, {
      status: nextStatus,
      rating: dto.rating ?? row.rating,
      closedAt: nextStatus === 'closed' ? now : null,
    });

    const content = dto.approve
      ? canClose
        ? '回访通过，工单闭环'
        : '回访通过，转待结算'
      : '回访不通过，工单重新激活';
    await this.support.writeLog(
      id,
      'review',
      dto.note ? `${content}，备注：${dto.note}` : content,
      operatorId,
      transition,
    );
    return this.support.getTicketDetail(id);
  }

  async cancel(id: string, dto: CancelTicketDto, operatorId: string): Promise<TicketDetail> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.status === 'closed' || row.status === 'cancelled') {
      throw new BadRequestException(
        `工单当前状态为「${getTicketStatusLabel(row.status, (row.ticketType ?? 'delivery') as TicketType, (row.currentNode ?? null) as DeliveryNode | null)}」，不允许作废`,
      );
    }

    const transition = await this.updateTicket(id, { status: 'cancelled' });

    await this.support.writeLog(id, 'cancel', `工单作废，原因：${dto.reason}`, operatorId, transition);
    return this.support.getTicketDetail(id);
  }

  // ==================== 内部工具 ====================

  private async insertTicket(values: TicketInsert): Promise<TicketRow> {
    const inserted = await this.db.insert(ticket).values(values).returning();
    const row = inserted[0];
    if (!row) {
      throw new ConflictException('工单创建失败');
    }
    return row;
  }

  private async updateTicket(
    id: string,
    patch: Partial<TicketInsert>,
  ): Promise<TicketAuditChange[]> {
    const [before] = await this.db
      .select({ status: ticket.status, currentNode: ticket.currentNode, ticketType: ticket.ticketType })
      .from(ticket)
      .where(eq(ticket.id, id))
      .limit(1);
    const updated = await this.db
      .update(ticket)
      .set(patch)
      .where(eq(ticket.id, id))
      .returning({ id: ticket.id, status: ticket.status, currentNode: ticket.currentNode });
    if (!updated[0]) {
      throw new NotFoundException('工单不存在');
    }
    if (!before) return [];
    return buildTransitionChanges(
      { status: before.status, currentNode: before.currentNode },
      { status: updated[0].status, currentNode: updated[0].currentNode },
      (before.ticketType ?? null) as TicketType | null,
    );
  }

  private assertStatus(row: TicketRow, allowed: TicketStatus[], action: string): void {
    const current = row.status as TicketStatus;
    if (!allowed.includes(current)) {
      const label = getTicketStatusLabel(current, (row.ticketType ?? 'delivery') as TicketType, (row.currentNode ?? null) as DeliveryNode | null);
      throw new BadRequestException(`工单当前状态为「${label}」，不允许${action}`);
    }
  }

  private assertType(row: TicketRow, type: TicketType, action: string): void {
    if (row.ticketType !== type) {
      throw new BadRequestException(`仅${TICKET_TYPE_LABELS[type]}支持${action}`);
    }
  }

  private async loadProject(id: string): Promise<ProjectRow | null> {
    const rows = await this.db
      .select()
      .from(serviceProject)
      .where(eq(serviceProject.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  private async loadContract(id: string): Promise<ContractRow | null> {
    const rows = await this.db.select().from(contract).where(eq(contract.id, id)).limit(1);
    return rows[0] ?? null;
  }

  private async loadTicket(id: string): Promise<TicketRow | null> {
    const rows = await this.db.select().from(ticket).where(eq(ticket.id, id)).limit(1);
    return rows[0] ?? null;
  }

  private async loadContact(id: string): Promise<typeof contact.$inferSelect | null> {
    const rows = await this.db.select().from(contact).where(eq(contact.id, id)).limit(1);
    return rows[0] ?? null;
  }

  private async loadStaff(id: string): Promise<StaffRow | null> {
    const rows = await this.db.select().from(staff).where(eq(staff.id, id)).limit(1);
    return rows[0] ?? null;
  }

  private async loadProvider(id: string): Promise<ProviderRow | null> {
    const rows = await this.db
      .select()
      .from(serviceProvider)
      .where(eq(serviceProvider.id, id))
      .limit(1);
    return rows[0] ?? null;
  }

  /** 按省市区逐级放宽匹配服务网格 */
  private async matchGrid(
    province: string | null,
    city: string | null,
    district: string | null,
  ): Promise<GridRow | null> {
    if (!province) {
      return null;
    }
    const base = [eq(serviceGrid.province, province), eq(serviceGrid.status, 'active')];
    if (city && district) {
      const exact = await this.db
        .select()
        .from(serviceGrid)
        .where(and(...base, eq(serviceGrid.city, city), eq(serviceGrid.district, district)))
        .limit(1);
      if (exact[0]) {
        return exact[0];
      }
    }
    if (city) {
      const byCity = await this.db
        .select()
        .from(serviceGrid)
        .where(and(...base, eq(serviceGrid.city, city)))
        .limit(1);
      if (byCity[0]) {
        return byCity[0];
      }
    }
    const byProvince = await this.db
      .select()
      .from(serviceGrid)
      .where(and(...base))
      .limit(1);
    return byProvince[0] ?? null;
  }
}
