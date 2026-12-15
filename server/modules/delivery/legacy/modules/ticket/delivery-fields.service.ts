import { gridAddressCondition } from './grid-manager';
import { DebugTaskNotificationService } from '../../../debug-task-notification.service';
import { Optional } from '@nestjs/common';
import { DeliveryDirectoryService } from '../../../directory.service';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, sql, inArray } from 'drizzle-orm';
import {
  contractDeliverySourceSchema,
  createDeliverySubsystemSchema,
  deliveryFieldValuesSchema,
  readContractDeliverySource,
  readDeliveryFieldValues,
  type ContractDeliverySource,
  type DeliveryFieldDocument,
  type DeliveryFieldValues,
  type ConstructionDispatchResultRequest,
  type ConstructionDispatchResultResponse,
  type TicketStatus,
  type DeliverySubsystem,
  type SaveDeliveryFieldsRequest,
  type DeliveryCreateContext,
  type DeliveryProjectManager,
} from '@shared/delivery-source/api.interface';
import {
  contract,
  serviceGrid,
  serviceProject,
  serviceSubsystem,
  staff,
  ticket,
  ticketLog,
  sysParam,
} from '../../database/schema';
import { TicketSupportService, type TicketRow } from './ticket-support.service';
import { describeContractSourceChanges, describeDeliveryChanges } from './delivery-change-log';
import { serviceAddressChanged, validateAddressSource, validateServiceAddress } from './amap-geocode';

type SubsystemRow = typeof serviceSubsystem.$inferSelect;

@Injectable()
export class DeliveryFieldsService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly support: TicketSupportService,
    @Optional() private readonly directory?: DeliveryDirectoryService,
    @Optional() private readonly debugNotifications?: DebugTaskNotificationService,
  ) {}

  private async context(id: string) {
    const row: TicketRow = await this.support.getTicketOrThrow(id);
    if (row.ticketType !== 'delivery') throw new BadRequestException('该接口仅用于交付工单');
    const contracts = row.contractId
      ? await this.db.select().from(contract).where(eq(contract.id, row.contractId)).limit(1)
      : [];
    const sourceContract = contracts[0] ?? null;
    const projectId: string | null =
      row.status === 'pending_project'
        ? null
        : (row.projectId ?? sourceContract?.projectId ?? null);
    const projects = projectId
      ? await this.db.select().from(serviceProject).where(eq(serviceProject.id, projectId)).limit(1)
      : [];
    return { row, sourceContract, project: projects[0] ?? null, projectId };
  }

  private mapSubsystem(row: SubsystemRow, address: string | null): DeliverySubsystem {
    return {
      id: row.id,
      name: row.name,
      projectId: row.projectId,
      contractId: row.contractId,
      createdAt: row.createdAt.toISOString(),
      productType: row.productType,
      systemSoftware: row.systemSoftware,
      parkcode: row.parkcode,
      authorizationTime: row.authorizationTime,
      carparkCount: row.carparkCount,
      channelCount: row.channelCount,
      address,
    };
  }

  async get(id: string): Promise<DeliveryFieldDocument> {
    const { row, sourceContract, project, projectId } = await this.context(id);
    const values: DeliveryFieldValues =
      row.deliveryFields === null
        ? readDeliveryFieldValues({
            province: row.province ?? '',
            city: row.city ?? '',
            district: row.district ?? '',
            serviceAddress: row.serviceAddress ?? project?.address ?? '',
            parkingContact: row.contactName ?? '',
            parkingContactPhone: row.contactPhone ?? '',
            constructionStaffId:
              row.currentNode === 'construction' ? (row.handlerStaffId ?? '') : '',
          })
        : readDeliveryFieldValues(row.deliveryFields);
    if (!values.parkingContactPhone && row.contactPhone)
      values.parkingContactPhone = row.contactPhone;
    const source: ContractDeliverySource = {
      ...(values.manualSource ?? readContractDeliverySource(sourceContract?.deliverySource)),
      ...(values.serviceLevel ? { serviceLevel: values.serviceLevel } : {}),
    };
    const matchedManager = await this.resolveManager(
      values.province || row.province || '',
      values.city || row.city || '',
      values.district || row.district || '', values.town,
    );
    const managerId = matchedManager.staffId;
    values.projectManagerStaffId = managerId || '';
    const managerRows = managerId
      ? await this.db
          .select({ name: staff.name })
          .from(staff)
          .where(eq(staff.id, managerId))
          .limit(1)
      : [];
    const selected = values.subsystemIds.length
      ? await this.db
          .select()
          .from(serviceSubsystem)
          .where(inArray(serviceSubsystem.id, values.subsystemIds))
      : [];
    const doc: DeliveryFieldDocument = {
      ticketId: row.id,
      revision: row.deliveryRevision ?? 0,
      contractId: row.contractId,
      contractNo: sourceContract?.docNo ?? null,
      projectId,
      projectName: project?.name ?? null,
      projectAddress: project?.address ?? null,
      projectManagerName: managerRows[0]?.name ?? null,
      erpOrderNo: values.orderNo || sourceContract?.orderNo || null,
      needConstruction: row.needConstruction ?? sourceContract?.needConstruction ?? null,
      debugMode: ['onsite', 'remote', 'none'].includes(row.dispatchMode ?? '')
        ? row.dispatchMode
        : (sourceContract?.debugMode ?? null),
      surveyTicketNo: source.surveyTicketNo || null,
      materialRows:
        source.materialOrderNo &&
        source.materialOrderNo === (values.orderNo || sourceContract?.orderNo)
          ? source.materialRows
          : [],
      surveyAttachments:
        source.surveyAttachmentNo && source.surveyAttachmentNo === source.surveyTicketNo
          ? source.surveyAttachments
          : [],
      source,
      values,
      subsystems: selected.map((item: SubsystemRow) =>
        this.mapSubsystem(item, project?.address ?? null),
      ),
      missingFields: [],
    };
    doc.missingFields = this.missing(doc);
    return doc;
  }

  private missing(doc: DeliveryFieldDocument): string[] {
    const fields: string[] = [];
    if (!doc.contractId) fields.push('销售合同');
    if (!doc.projectId) fields.push('关联项目');
    if (!doc.source.salesUserId && !doc.source.salesName) fields.push('销售员');
    if (!doc.source.acceptanceRequirement) fields.push('验收要求');
    if (
      !doc.values.serviceAddress ||
      !doc.values.province ||
      !doc.values.city ||
      !doc.values.district
    ) {
      fields.push('服务地址（省市区、详细地址）');
    }
    if (doc.values.latitude === null || doc.values.longitude === null)
      fields.push('服务地址（经纬度）');
    if (!doc.values.parkingContact) fields.push('车场联系人');
    if (!doc.values.parkingContactPhone) fields.push('车场联系人联系方式');
    if (!doc.projectManagerName) fields.push('项目负责人');
    if (doc.needConstruction) {
      if (!doc.values.plannedConstructionStart) fields.push('预期施工开始时间');
      if (!doc.values.plannedConstructionEnd) fields.push('预期施工结束时间');
      if (!doc.values.constructionStaffId) fields.push('施工服务商');
    }
    if (doc.debugMode && doc.debugMode !== 'none') {
      if (!doc.materialRows.length) fields.push('物料清单');
      if (!doc.values.debugStaffId) fields.push('调试服务商');
      if (!doc.values.subsystemIds.length) fields.push('关联子系统');
    }
    return fields;
  }

  async save(
    id: string,
    body: SaveDeliveryFieldsRequest,
    operatorId: string,
  ): Promise<DeliveryFieldDocument> {
    validateAddressSource(body.addressSource);
    const parsed = deliveryFieldValuesSchema.safeParse(body.values);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '字段格式不正确');
    const values: DeliveryFieldValues = parsed.data;
    const { row, projectId } = await this.context(id);
    const current = await this.get(id);
    let matchedGridId: string | null | undefined;
    if (values.projectManagerStaffId !== current.values.projectManagerStaffId)
      throw new BadRequestException('项目负责人按服务地址匹配网格，不可手动修改');
    const addressChanged = serviceAddressChanged(current.values, values);
    if (addressChanged) {
      await validateServiceAddress(values, body.addressSource);
      const manager = await this.resolveManager(values.province, values.city, values.district, values.town);
      if (!manager.staffId)
        throw new BadRequestException('服务地址未匹配到启用的网格负责人，请先维护服务网格');
      values.projectManagerStaffId = manager.staffId;
      matchedGridId = manager.gridId;
    }
    if (
      JSON.stringify(values.manualSource) !== JSON.stringify(current.values.manualSource) ||
      values.orderNo !== current.values.orderNo ||
      values.serviceMaterialCode !== current.values.serviceMaterialCode
    )
      throw new BadRequestException('项目、订单和服务物料来源不能通过普通资料保存修改');
    if (JSON.stringify(values.acceptanceFiles) !== JSON.stringify(current.values.acceptanceFiles)) {
      const task = await this.db.select({id:sysParam.id}).from(sysParam).where(eq(sysParam.paramKey,'delivery-acceptance-task:'+id)).limit(1);
      if(task.length)throw new BadRequestException('请由指定验收人员通过验收任务维护附件并提交');
    }
    if (values.debugStaffId !== current.values.debugStaffId) {
      const managed = await this.db
        .select({ id: sysParam.id })
        .from(sysParam)
        .where(eq(sysParam.paramKey, 'delivery-provider-assignment:' + id))
        .limit(1);
      if (managed.length)
        throw new BadRequestException('调试服务商由群内确认待办回填，不能通过普通编辑修改');
    }
    if (values.constructionStaffId !== current.values.constructionStaffId) {
      throw new BadRequestException('施工服务商由外部系统回填，不能在艾服务中修改');
    }
    if (
      values.constructionProjectListUrl !== current.values.constructionProjectListUrl ||
      values.constructionProjectList !== current.values.constructionProjectList ||
      values.debugProjectListUrl !== current.values.debugProjectListUrl ||
      values.debugProjectList !== current.values.debugProjectList
    ) {
      throw new BadRequestException('交底资料由服务商确认待办回填，不能通过普通编辑修改');
    }
    const personIds: string[] = [...new Set([values.debugStaffId, values.assistDebugStaffId].filter(Boolean))];
    if (personIds.length) {
      const people = await this.db
        .select({ id: staff.id, status: staff.status })
        .from(staff)
        .where(inArray(staff.id, personIds));
      if (
        people.length !== personIds.length ||
        people.some((person) => person.status !== 'active')
      ) {
        throw new BadRequestException('请选择启用中的实际执行人员');
      }
    }
    const subsystems = values.subsystemIds.length
      ? await this.db
          .select()
          .from(serviceSubsystem)
          .where(inArray(serviceSubsystem.id, values.subsystemIds))
      : [];
    if (
      subsystems.length !== values.subsystemIds.length ||
      subsystems.some((item: SubsystemRow) => item.projectId !== projectId)
    ) {
      throw new BadRequestException('关联子系统必须属于当前工单的项目');
    }
    for (const count of values.subsystemCounts) {
      const subsystem = subsystems.find((item: SubsystemRow) => item.id === count.subsystemId);
      if (
        !subsystem ||
        subsystem.systemSoftware.trim().toUpperCase() !== 'ACMS' ||
        subsystem.parkcode
      ) {
        throw new BadRequestException('仅ACMS无parkcode时可在调试工单填写车场数和通道数');
      }
    }
    const assigned = row.currentNode === 'debugging' ? values.debugStaffId : '';
    const updated = await this.db
      .update(ticket)
      .set({
        deliveryFields: values,
        deliveryRevision: body.revision + 1,
        ...(matchedGridId !== undefined ? { gridId: matchedGridId } : {}),
        ...(row.currentNode === 'debugging' &&
        row.status === 'pending_subsystem' &&
        values.subsystemIds.length
          ? { status: 'pending_debugging' }
          : {}),
        province: values.province || null,
        city: values.city || null,
        district: values.district || null,
        serviceAddress: values.serviceAddress || null,
        contactName: values.parkingContact || null,
        contactPhone: values.parkingContactPhone || null,
        ...(assigned ? { handlerStaffId: assigned } : {}),
        updatedAt: new Date(),
        updatedBy: operatorId,
      })
      .where(
        and(eq(ticket.id, id), sql`COALESCE(${ticket.deliveryRevision}, 0) = ${body.revision}`),
      )
      .returning({ id: ticket.id });
    if (!updated.length) throw new ConflictException('工单已被其他人修改，请刷新后重试');
    for (const count of values.subsystemCounts) {
      if (count.carparkCount === null || count.channelCount === null) continue;
      await this.db
        .update(serviceSubsystem)
        .set({
          carparkCount: count.carparkCount,
          channelCount: count.channelCount,
          countsSourceTicketId: id,
          updatedAt: new Date(),
          updatedBy: operatorId,
        })
        .where(eq(serviceSubsystem.id, count.subsystemId));
    }
    await this.support.writeLog(
      id,
      'delivery_fields',
      describeDeliveryChanges(current.values, values),
      operatorId,
    );
    if (!addressChanged && ['construction','debugging'].includes(row.currentNode ?? ''))
      await this.debugNotifications?.queueCurrent(id, operatorId);
    return this.get(id);
  }

  async receiveConstructionDispatch(
    id: string,
    body: ConstructionDispatchResultRequest,
  ): Promise<ConstructionDispatchResultResponse> {
    const managed = await this.db
      .select({ id: sysParam.id })
      .from(sysParam)
      .where(eq(sysParam.paramKey, 'delivery-provider-assignment:' + id))
      .limit(1);
    if (managed.length)
      throw new BadRequestException('此工单的服务商由群内确认回填，不能由外部回调覆盖');
    const { row, sourceContract } = await this.context(id);
    const current = await this.get(id);
    const status = row.status as TicketStatus;
    const response = (
      applied: boolean,
      nextStatus: TicketStatus,
      revision: number,
    ): ConstructionDispatchResultResponse => ({
      ticketId: id,
      constructionStaffId: body.constructionStaffId,
      status: nextStatus,
      revision,
      applied,
    });
    if (sourceContract?.needConstruction === false || row.needConstruction === false) {
      throw new BadRequestException('无需施工的工单不能接收施工派单结果');
    }
    if (
      current.values.constructionStaffId === body.constructionStaffId &&
      !['pending_dispatch', 'pending_accept', 'accepted', 'appointed'].includes(status)
    ) {
      return response(false, status, row.deliveryRevision ?? 0);
    }
    if (
      row.currentNode !== 'construction' ||
      ![
        'pending_dispatch',
        'pending_construction',
        'pending_accept',
        'accepted',
        'appointed',
      ].includes(status)
    ) {
      throw new ConflictException('施工已开始或工单已流转，不能用派单回填重置节点');
    }
    if ((row.deliveryRevision ?? 0) !== body.revision) {
      throw new ConflictException('派单结果对应的工单版本已过期，请核对后重试');
    }
    const people = await this.db
      .select({ id: staff.id, status: staff.status })
      .from(staff)
      .where(eq(staff.id, body.constructionStaffId))
      .limit(1);
    if (!people.length || people[0].status !== 'active') {
      throw new BadRequestException('施工服务商必须映射为艾服务中已启用的实际执行人员');
    }
    const nextRevision = body.revision + 1;
    const updated = await this.db
      .update(ticket)
      .set({
        deliveryFields: { ...current.values, constructionStaffId: body.constructionStaffId },
        handlerStaffId: body.constructionStaffId,
        status: 'pending_construction',
        deliveryRevision: nextRevision,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(ticket.id, id),
          eq(ticket.currentNode, 'construction'),
          eq(ticket.status, row.status),
          sql`COALESCE(${ticket.deliveryRevision}, 0) = ${body.revision}`,
        ),
      )
      .returning({ id: ticket.id });
    if (!updated.length) throw new ConflictException('工单已变化，请重新核对派单结果');
    await this.db.insert(ticketLog).values({
      ticketId: id,
      action: 'construction_dispatch_received',
      content: JSON.stringify({
        source: 'service_provider_system',
        constructionStaffId: body.constructionStaffId,
        status: 'pending_construction',
        revision: nextRevision,
      }),
    });
    await this.debugNotifications?.queueCurrent(id, row.createdBy || '');
    return response(true, 'pending_construction', nextRevision);
  }

  async saveSource(id: string, input: unknown, operatorId: string): Promise<void> {
    const parsed = contractDeliverySourceSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '合同字段格式不正确');
    const rows = await this.db.select().from(contract).where(eq(contract.id, id)).limit(1);
    if (!rows.length) throw new NotFoundException('销售合同不存在');
    const current = readContractDeliverySource(rows[0].deliverySource);
    const source = {
      ...current,
      salesUserId: parsed.data.salesUserId,
      serviceLevel: parsed.data.serviceLevel,
      surveyTicketNo: parsed.data.surveyTicketNo,
      acceptanceRequirement: parsed.data.acceptanceRequirement,
    };
    const saved = await this.db
      .update(contract)
      .set({
        deliverySource: source,
        updatedAt: new Date(),
        updatedBy: operatorId,
      })
      .where(eq(contract.id, id))
      .returning({ id: contract.id });
    if (!saved.length) throw new NotFoundException('销售合同不存在');
    const changes = describeContractSourceChanges(current, source);
    await this.db.execute(sql`INSERT INTO ticket_log (ticket_id, action, content, operator)
      SELECT id, 'delivery_source', ${changes}, ROW(${operatorId})::user_profile
      FROM ticket WHERE contract_id = ${id}::uuid AND ticket_type = 'delivery'`);
  }

  async listSubsystems(id: string): Promise<DeliverySubsystem[]> {
    const { project, projectId } = await this.context(id);
    if (!projectId) return [];
    const rows = await this.db
      .select()
      .from(serviceSubsystem)
      .where(eq(serviceSubsystem.projectId, projectId));
    return rows.map((item: SubsystemRow) => this.mapSubsystem(item, project?.address ?? null));
  }

  async createContext(id: string): Promise<DeliveryCreateContext> {
    const rows = await this.db.select().from(contract).where(eq(contract.id, id)).limit(1);
    const row = rows[0];
    if (!row) throw new NotFoundException('销售合同不存在');
    if (!['onsite', 'remote', 'none'].includes(row.debugMode))
      throw new BadRequestException('合同调试要求不正确');
    return {
      contractId: row.id,
      contractNo: row.docNo,
      projectId: row.projectId,
      orderNo: row.orderNo,
      needConstruction: row.needConstruction,
      debugMode: row.debugMode as DeliveryCreateContext['debugMode'],
      source: readContractDeliverySource(row.deliverySource),
    };
  }

  async resolveManager(
    province: string,
    city: string,
    district: string,
    town = '',
  ): Promise<DeliveryProjectManager> {
    if (!province || !city || !district) return { gridId: null, staffId: null, staffName: null };
    await this.directory?.refreshGridReferences();
    const rows = await this.db
      .select({ gridId: serviceGrid.id, staffId: staff.id, staffName: staff.name })
      .from(serviceGrid)
      .leftJoin(staff, eq(staff.id, serviceGrid.staffId))
      .where(
        and(
          gridAddressCondition(sql`${province}`, sql`${city}`, sql`${district}`, sql`${town.trim()}`),
        ),
      )
      .limit(2);
    if (rows.length > 1)
      throw new BadRequestException('同一省市区及镇街匹配到多个网格，请核查该镇街的网格配置');
    return rows[0] ?? { gridId: null, staffId: null, staffName: null };
  }

  async createSubsystem(
    id: string,
    input: unknown,
    operatorId: string,
  ): Promise<DeliverySubsystem> {
    const parsed = createDeliverySubsystemSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '子系统字段不完整');
    const { row, project, projectId } = await this.context(id);
    if (!projectId || !row.contractId) throw new BadRequestException('请先为工单关联合同与项目');
    const value = parsed.data;
    const rows = await this.db
      .insert(serviceSubsystem)
      .values({
        name: value.name,
        projectId,
        contractId: row.contractId,
        productType: value.productType,
        systemSoftware: value.systemSoftware,
        parkcode: value.parkcode || null,
        authorizationTime: value.authorizationTime || null,
        createdBy: operatorId,
        updatedBy: operatorId,
      })
      .returning();
    const created = rows[0];
    if (!created) throw new BadRequestException('子系统创建失败');
    await this.support.writeLog(id, 'subsystem_create', `创建子系统：${value.name}`, operatorId);
    return this.mapSubsystem(created, project?.address ?? null);
  }
}
