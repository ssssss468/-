import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import { buildDeliveryReadonlyDetails } from '@shared/delivery-source/readonly-details';
import { DebugReadinessService } from '../../../debug-readiness.service';
import { DeliverySubsystemReader } from './delivery-subsystem-reader.service';
import { DeliveryPermissionService, DELIVERY_MANAGER_ROLES } from '../settings/delivery-permission.service';
import { gridAddressCondition } from './grid-manager';
import { DebugTaskNotificationService } from '../../../debug-task-notification.service';
import { ConstructionTaskNotificationService } from '../../../construction-task-notification.service';
import { ProviderContactDirectoryService } from '../../../provider-contact-directory.service';
import { erpContractRequirementIssues } from '@shared/delivery-source/erp-contract-source';
import { Optional } from '@nestjs/common';
import { DeliveryDirectoryService } from '../../../directory.service';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  AuthNPaasService,
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, eq, sql, inArray } from 'drizzle-orm';
import {
  contractDeliverySourceSchema,
  editableDeliveryFieldValuesSchema,
  readContractDeliverySource,
  readDeliveryFieldValues,
  resolveConstructionBriefingFiles,
  resolveDebugBriefingFiles,
  type ContractDeliverySource,
  type DeliveryFieldDocument,
  type DeliveryFieldValues,
  type ConstructionDispatchResultRequest,
  type ConstructionDispatchResultResponse,
  type TicketStatus,
  type DeliverySubsystem,
  type SaveDeliveryFieldsRequest,
  type DeliveryCreateContext,
  type DeliveryFieldOptions,
  type DeliveryProjectManager,
} from '@shared/delivery-source/api.interface';
import {
  DELIVERY_EDITABLE_FIELD_LABELS,
  DELIVERY_EDITABLE_FIELDS,
  editableDeliveryFields,
  type DeliveryEditableField,
} from '@shared/delivery-source/ticket-edit-permissions';
import { INTERNAL_STAFF_TYPES } from './ticket-create-access';
import { isExternalDebugTicketById } from './external-debug-ticket';
import { DeliveryBaseReader } from '../../../base-reader.service';
import { isExternalDebugStaff } from '../../../debug-preparation';
import { briefingFilesFor } from '../../../briefing-files.config';
import { text as baseText } from '../../../../service-center/base-value';
import {
  contract,
  serviceGrid,
  serviceProject,
  serviceProvider,
  serviceSubsystem,
  staff,
  ticket,
  ticketLog,
  sysParam,
} from '../../database/schema';
import { TicketSupportService, type TicketRow } from './ticket-support.service';
import { describeContractSourceChanges, describeDeliveryChanges } from './delivery-change-log';
import { buildTicketAudit, buildTransitionChanges } from '@shared/delivery-source/ticket-audit';
import { serviceAddressChanged, validateAddressSource, validateServiceAddress } from './amap-geocode';

type SubsystemRow = typeof serviceSubsystem.$inferSelect;

@Injectable()
export class DeliveryFieldsService {
  private readonly logger = new Logger(DeliveryFieldsService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly support: TicketSupportService,
    @Optional() private readonly directory?: DeliveryDirectoryService,
    @Optional() private readonly debugNotifications?: DebugTaskNotificationService,
    @Optional() private readonly constructionNotifications?: ConstructionTaskNotificationService,
    @Optional() private readonly subsystemReader?: DeliverySubsystemReader,
    @Optional() private readonly accounts?: AuthNPaasService,
    @Optional() private readonly readiness?: DebugReadinessService,
    @Optional() private readonly deliveryPermissions?: DeliveryPermissionService,
    @Optional() private readonly base?: DeliveryBaseReader,
    @Optional() private readonly providerContacts?: ProviderContactDirectoryService,
  ) {}

  async context(id: string) {
    const row: TicketRow = await this.support.getTicketOrThrow(id);
    if (row.ticketType !== 'delivery') throw new BadRequestException('该接口仅用于交付工单');
    const contracts = row.contractId
      ? await this.db.select().from(contract).where(eq(contract.id, row.contractId)).limit(1)
      : [];
    const sourceContract = contracts[0] ?? null;
    const projectId: string | null = row.status === 'pending_project' ? null : (row.projectId ?? null);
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
      parkingSpaceCount: row.parkingSpaceCount ?? null,
      address,
    };
  }

  async get(id: string, survey?: { approval: import('@shared/delivery-source/survey-approvals').SurveyApprovalResult | null }, roles: string[] = []): Promise<DeliveryFieldDocument> {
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
    if (!values.parkingContact && row.contactName) values.parkingContact = row.contactName;
    if (!values.serviceAddress && row.serviceAddress) values.serviceAddress = row.serviceAddress;
    const source: ContractDeliverySource = {
      ...(values.manualSource ?? readContractDeliverySource(sourceContract?.deliverySource)),
      ...(values.serviceLevel ? { serviceLevel: values.serviceLevel } : {}),
    };
    const matchedManager = await this.resolveManager(
      values.province || row.province || '',
      values.city || row.city || '',
      values.district || row.district || '', values.town,
    );
    const storedManagerId = values.projectManagerStaffId;
    let managerId = storedManagerId;
    let managerRows = managerId
      ? await this.db
          .select({ name: staff.name })
          .from(staff)
          .where(eq(staff.id, managerId))
          .limit(1)
      : [];
    if (!managerRows.length) {
      managerId = matchedManager.staffId || '';
      managerRows = managerId
        ? await this.db
            .select({ name: staff.name })
            .from(staff)
            .where(eq(staff.id, managerId))
            .limit(1)
        : [];
    }
    values.projectManagerStaffId = managerId;
    const legacyIds = values.subsystemIds.filter(id => !id.startsWith('base:'));
    const constructionStaffId =
      values.constructionStaffId ||
      (row.currentNode === 'construction' && ['pending_dispatch', 'pending_construction', 'pending_accept', 'accepted', 'appointed', 'in_progress'].includes(row.status)
        ? row.handlerStaffId ?? ''
        : '');
    const debugStaffId =
      values.debugStaffId ||
      (row.currentNode === 'debugging' ? row.handlerStaffId ?? '' : '');
    const providerIds = [...new Set([
      constructionStaffId,
      debugStaffId,
      values.assistDebugStaffId,
    ].filter(Boolean))];
    const providerRows = providerIds.length
      ? await this.db
          .select({
            id: staff.id,
            name: staff.name,
            phone: staff.phone,
            staffNo: staff.staffNo,
            staffType: staff.staffType,
            providerId: staff.providerId,
          })
          .from(staff)
          .where(inArray(staff.id, providerIds))
      : [];
    const contactPhones = await this.providerContactPhones(providerRows);
    const teamIds = [...new Set(
      providerRows.map(person => person.providerId).filter((id): id is string => !!id),
    )];
    const teamRows = teamIds.length
      ? await this.db
          .select({ id: serviceProvider.id, name: serviceProvider.name })
          .from(serviceProvider)
          .where(inArray(serviceProvider.id, teamIds))
      : [];
    const providerPerson = (staffId: string) =>
      providerRows.find(person => person.id === staffId) ?? null;
    const providerName = (staffId: string) => providerPerson(staffId)?.name ?? null;
    const providerTeamName = (staffId: string) => {
      const providerId = providerPerson(staffId)?.providerId;
      return providerId ? teamRows.find(team => team.id === providerId)?.name ?? null : null;
    };
    const providerPhone = (staffId: string) => {
      const person = providerPerson(staffId);
      if (!person) return null;
      const phone = person.phone?.trim() || '';
      if (phone && phone !== '-') return phone;
      return contactPhones.get(person.id) ?? null;
    };
    const debugExternal = isExternalDebugStaff(providerPerson(debugStaffId));
    const selected: DeliverySubsystem[] = this.subsystemReader
      ? await this.subsystemReader.selected(values.subsystemIds, projectId ?? '', project?.address ?? null, this.subsystemReader.projectReference(project, false))
      : legacyIds.length ? (await this.db.select().from(serviceSubsystem).where(inArray(serviceSubsystem.id, legacyIds)))
          .map((item: SubsystemRow) => this.mapSubsystem(item, project?.address ?? null)) : [];
    if (!this.subsystemReader && values.subsystemIds.some(id => id.startsWith('base:')))
      throw new ServiceUnavailableException('正式子系统读取服务未配置');
    const doc: DeliveryFieldDocument = {
      ticketId: row.id,
      revision: row.deliveryRevision ?? 0,
      contractId: row.contractId,
      contractNo: sourceContract?.docNo ?? null,
      contractName: sourceContract?.title ?? null,
      projectId,
      projectName: project?.name ?? null,
      projectAddress: project?.address ?? null,
      projectManagerName: managerRows[0]?.name ?? null,
      salesDisplayName: source.salesName || null,
      erpOrderNo: values.orderNo || sourceContract?.orderNo || null,
      needConstruction: row.needConstruction ?? sourceContract?.needConstruction ?? null,
      debugMode: normalizeDebugMode(row.dispatchMode) ?? normalizeDebugMode(sourceContract?.debugMode),
      surveyTicketNo: source.surveyTicketNo || null,
      materialRows: (() => {
        const contractSource = readContractDeliverySource(sourceContract?.deliverySource);
        const materialSource =
          source.materialOrderNo || source.materialRows.length ? source : contractSource;
        if (!materialSource.materialOrderNo) return materialSource.materialRows;
        return materialSource.materialOrderNo === (values.orderNo || sourceContract?.orderNo)
          ? materialSource.materialRows
          : [];
      })(),
      surveyAttachments:
        source.surveyAttachmentNo && source.surveyAttachmentNo === source.surveyTicketNo
          ? source.surveyAttachments
          : [],
      source,
      values,
      providerStaffNames: {
        constructionStaffName: providerName(constructionStaffId),
        debugStaffName: providerName(debugStaffId),
        assistDebugStaffName: providerName(values.assistDebugStaffId),
        constructionTeamName: providerTeamName(constructionStaffId),
        constructionContactPhone: providerPhone(constructionStaffId),
        debugTeamName: debugExternal ? providerTeamName(debugStaffId) : null,
        debugContactPhone: debugExternal ? providerPhone(debugStaffId) : null,
        debugExternal,
      },
      constructionTransferState: await this.constructionTransferState(
        row,
        values.constructionStaffId,
        roles,
      ),
      subsystems: selected.map(item => ({
        ...item,
        channelCount: values.subsystemCounts.find(c => c.subsystemId === item.id)?.channelCount ?? null,
        parkingSpaceCount: values.subsystemCounts.find(c => c.subsystemId === item.id)?.parkingSpaceCount ??
          item.parkingSpaceCount ?? null,
      })),
      missingFields: [],
    };
    doc.missingFields = this.missing(doc);
    // Resolve an explicitly associated platform account, never a guessed name.
    const salesRows = !source.salesName && source.salesUserId
      ? await this.db.select({ name: staff.name }).from(staff)
          .where(eq(staff.platformUserId, source.salesUserId)).limit(2)
      : [];
    let salesName = source.salesName || (salesRows.length === 1 ? salesRows[0].name : null);
    if (!salesName && /^\d{1,30}$/.test(source.salesUserId) && this.accounts) {
      try {
        const [person] = await this.accounts.listUsersByIds([source.salesUserId]);
        if (person?.miaodaUserID === source.salesUserId)
          salesName = person.name?.zh_cn || person.name?.en_us || null;
      } catch {
        salesName = '姓名暂不可用';
      }
    }
    doc.salesDisplayName = salesName || null;
    const readiness = this.readiness && row.currentNode === 'debugging'
      ? await this.readiness.inspect(row) : null;
    doc.readonlyDetails = buildDeliveryReadonlyDetails(doc, {
      ticketNo: row.ticketNo, title: row.title, createdAt: row.createdAt,
      status: readiness && !readiness.protected ? readiness.status : row.status, currentNode: row.currentNode,
      contractName: sourceContract?.title,
      salesName,
      salesPhone: sourceContract
        ? readContractDeliverySource(sourceContract.deliverySource).salesPhone
        : null,
    }, { surveyApproval: survey?.approval });
    return doc;
  }

  private async providerContactPhones(
    rows: { id: string; phone: string; staffNo: string; staffType: string }[],
  ): Promise<Map<string, string>> {
    const phones = new Map<string, string>();
    if (!this.base) return phones;
    const missing = rows.filter(person =>
      person.staffType === 'provider_engineer' &&
      ['', '-'].includes(person.phone.trim()) &&
      person.staffNo.startsWith('BASE-'));
    if (!missing.length) return phones;
    try {
      const records = await this.base.batchGet(
        'providerContacts',
        missing.map(person => person.staffNo.slice(5)),
      );
      const byRecord = new Map(records.map(record => [record.record_id ?? '', record]));
      for (const person of missing) {
        const phone = baseText(byRecord.get(person.staffNo.slice(5))?.fields['手机号']).trim();
        if (phone) phones.set(person.id, phone);
      }
    } catch {
      this.logger.warn('服务商联系人手机号读取失败，暂用人员档案中的联系方式');
    }
    return phones;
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
    if (!doc.values.parkingContact) fields.push('现场联系人');
    if (!doc.values.parkingContactPhone) fields.push('现场联系人联系方式');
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

  private async constructionTransferState(
    row: TicketRow,
    staffId: string,
    roles: string[] = [],
  ): Promise<DeliveryFieldDocument['constructionTransferState']> {
    if (row.ticketType !== 'delivery' || !row.needConstruction)
      return { canTransfer: false, reason: '无需施工' };
    const endedReason: Record<string, string> = {
      completed: '工单已完成，不能转派施工服务商',
      closed: '工单已关闭，不能转派施工服务商',
      cancelled: '工单已取消，不能转派施工服务商',
    };
    if (endedReason[row.status])
      return { canTransfer: false, reason: endedReason[row.status] };
    if (row.currentNode !== 'construction')
      return { canTransfer: false, reason: '当前不在施工节点' };
    if (
      !['pending_dispatch', 'pending_construction', 'pending_accept', 'accepted', 'appointed', 'in_progress'].includes(row.status)
    ) {
      const permitted = roles.some(role => ['aiservice_admin', 'delivery_manager'].includes(role)) ||
        await this.hasConstructionTransferPermission(staffId, roles);
      if (!permitted)
        return { canTransfer: false, reason: '当前施工阶段不可转派' };
    }
    return { canTransfer: true, reason: '' };
  }

  private async hasConstructionTransferPermission(staffId: string, roles: string[] = []): Promise<boolean> {
    if (!this.deliveryPermissions || !staffId) return false;
    const perms = await this.deliveryPermissions.permissionsForStaff(staffId, roles);
    return perms.has('delivery_construction:transfer');
  }

  async transferConstruction(
    id: string,
    staffId: string,
    revision: number,
    operatorId: string,
    roles: string[] = [],
  ): Promise<DeliveryFieldDocument> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(staffId) ||
      !Number.isInteger(revision) || revision < 0)
      throw new BadRequestException('施工服务商转派参数不正确');
    const { row } = await this.context(id);
    const currentValues = readDeliveryFieldValues(row.deliveryFields);
    const operatorStaffId = await this.deliveryPermissions?.resolveStaffIdByUserId(operatorId);
    const state = await this.constructionTransferState(
      row,
      operatorStaffId || currentValues.constructionStaffId,
      roles,
    );
    if (!state.canTransfer) throw new BadRequestException(state.reason || '当前施工阶段不可转派');
    if ((row.deliveryRevision ?? 0) !== revision)
      throw new ConflictException('工单已被其他人修改，请刷新后重试');
    const contacts = this.providerContacts;
    if (!contacts)
      throw new ServiceUnavailableException('服务商联系人校验暂不可用，请稍后重试');
    const candidate = await contacts.resolveExternalStaff(staffId);
    const [previousStaff] = currentValues.constructionStaffId
      ? await this.db.select({ name: staff.name }).from(staff)
          .where(eq(staff.id, currentValues.constructionStaffId)).limit(1)
      : [];
    const previousName = previousStaff?.name || (currentValues.constructionStaffId ? '已指定服务商' : '未指定');
    await this.db.transaction(async tx => {
      const person = await contacts.materializeExternalStaff(candidate, tx);
      const updated = await tx
        .update(ticket)
        .set({
          deliveryFields: { ...currentValues, constructionStaffId: person.id },
          handlerStaffId: person.id,
          deliveryRevision: revision + 1,
          updatedAt: new Date(),
          updatedBy: operatorId,
        })
        .where(
          and(
            eq(ticket.id, id),
            eq(ticket.currentNode, 'construction'),
            sql`COALESCE(${ticket.deliveryRevision}, 0) = ${revision}`,
          ),
        )
        .returning({ id: ticket.id });
      if (!updated.length) throw new ConflictException('工单已被其他人修改，请刷新后重试');
      await this.debugNotifications?.enqueueConstructionTransfer(
        tx,
        id,
        person.id,
        operatorId,
        revision + 1,
      );
      await this.constructionNotifications?.enqueue(tx, id, person.id, operatorId);
      await tx.insert(ticketLog).values({
        ticketId: id,
        action: 'construction_provider_transfer',
        operator: operatorId,
        content: buildTicketAudit(
          '施工服务商由 ' + previousName + ' 转派给 ' + person.name + '，施工任务通知已排队',
          [{ field: '施工服务商', before: previousName, after: person.name }],
        ),
      });
    });
    await this.debugNotifications?.deliver(id);
    await this.constructionNotifications?.deliver(id);
    return this.get(id);
  }

  async save(
    id: string,
    body: SaveDeliveryFieldsRequest,
    operatorId: string,
    roles?: string[],
  ): Promise<DeliveryFieldDocument> {
    validateAddressSource(body.addressSource);
    const parsed = editableDeliveryFieldValuesSchema.safeParse(body.values);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '字段格式不正确');
    const values: DeliveryFieldValues = parsed.data;
    const { row } = await this.context(id);
    const current = await this.get(id);
    const editable = await this.editableFieldsFor(id, operatorId, roles, row, current.values);
    if (roles && editable.size === 0)
      throw new ForbiddenException('当前角色没有可编辑的工单字段');
    const managerActor = !roles || roles.some(role => DELIVERY_MANAGER_ROLES.includes(role));
    if (!editable.has('operatorInfo')) values.operatorInfo = current.values.operatorInfo;
    values.operatorPhone = current.values.operatorPhone;
    if (JSON.stringify(values.subsystemIds) !== JSON.stringify(current.values.subsystemIds) ||
        JSON.stringify(values.subsystemCounts) !== JSON.stringify(current.values.subsystemCounts))
      throw new BadRequestException('请通过专用子系统关联操作维护关联；数量维护尚未开放');

    let matchedGridId: string | null | undefined;
    let addressManager: { staffId: string | null; gridId: string | null } | undefined;
    const addressChanged = serviceAddressChanged(current.values, values);
    if (addressChanged) {
      if (!editable.has('serviceAddress'))
        throw new ForbiddenException('当前角色无权修改服务地址');
      await validateServiceAddress(values, body.addressSource);
      const manager = await this.resolveManager(values.province, values.city, values.district, values.town);
      if (!manager.staffId)
        throw new BadRequestException('服务地址未匹配到启用的网格负责人，请先维护服务网格');
      values.projectManagerStaffId = manager.staffId;
      matchedGridId = manager.gridId;
      addressManager = manager;
    } else if (values.projectManagerStaffId !== current.values.projectManagerStaffId) {
      throw new BadRequestException('项目负责人根据服务地址自动匹配，不可手动修改');
    }
    this.assertEditableFields(editable, values, current.values);
    if (
      JSON.stringify(values.manualSource) !== JSON.stringify(current.values.manualSource) ||
      values.orderNo !== current.values.orderNo ||
      values.serviceMaterialCode !== current.values.serviceMaterialCode
    )
      throw new BadRequestException('项目、订单和服务物料来源不能通过普通资料保存修改');
    if (JSON.stringify(values.acceptanceFiles) !== JSON.stringify(current.values.acceptanceFiles)) {
      if (!managerActor) throw new ForbiddenException('当前角色无权修改验收附件');
      const task = await this.db.select({id:sysParam.id}).from(sysParam).where(eq(sysParam.paramKey,'delivery-acceptance-task:'+id)).limit(1);
      if(task.length)throw new BadRequestException('请由指定验收人员通过验收任务维护附件并提交');
    }
    if (JSON.stringify(values.constructionDraft) !== JSON.stringify(current.values.constructionDraft) &&
        !managerActor)
      throw new ForbiddenException('当前角色无权修改施工资料');
    if (values.debugStaffId !== current.values.debugStaffId && !editable.has('debugStaffId'))
      throw new ForbiddenException('当前角色无权修改调试服务商');
    if (values.constructionStaffId !== current.values.constructionStaffId && !editable.has('constructionStaffId'))
      throw new ForbiddenException('当前角色无权修改施工服务商');
    if (values.assistDebugStaffId !== current.values.assistDebugStaffId && !editable.has('assistDebugStaffId'))
      throw new ForbiddenException('当前角色无权修改协助调试服务商');
    const constructionBriefingChanged =
      JSON.stringify(resolveConstructionBriefingFiles(current.values)) !==
      JSON.stringify(resolveConstructionBriefingFiles(values));
    if (!constructionBriefingChanged) {
      values.constructionProjectLists = current.values.constructionProjectLists;
      values.constructionProjectList = current.values.constructionProjectList;
      values.constructionProjectListUrl = current.values.constructionProjectListUrl;
    } else {
      if (!editable.has('constructionProjectLists'))
        throw new ForbiddenException('当前角色无权修改施工交底资料');
      const options = briefingFilesFor('construction');
      const selected = values.constructionProjectLists.map((item) => {
        const hit = options.find((option) => option.name === item.name);
        if (!hit) throw new BadRequestException('施工交底资料不在可选目录中，请重新选择');
        return { name: hit.name, url: hit.url };
      });
      values.constructionProjectLists = selected;
      values.constructionProjectList = selected.map((file) => file.name).join('、').slice(0, 200);
      values.constructionProjectListUrl = selected.length === 1 ? selected[0].url : '';
    }
    const debugBriefingChanged =
      JSON.stringify(resolveDebugBriefingFiles(current.values)) !==
      JSON.stringify(resolveDebugBriefingFiles(values));
    if (!debugBriefingChanged) {
      values.debugProjectLists = current.values.debugProjectLists;
      values.debugProjectList = current.values.debugProjectList;
      values.debugProjectListUrl = current.values.debugProjectListUrl;
    } else {
      if (!editable.has('debugProjectLists'))
        throw new ForbiddenException('当前角色无权修改调试交底资料');
      const options = briefingFilesFor('debugging');
      const selected = values.debugProjectLists.map((item) => {
        const hit = options.find((option) => option.name === item.name);
        if (!hit) throw new BadRequestException('调试交底资料不在可选目录中，请重新选择');
        return { name: hit.name, url: hit.url };
      });
      values.debugProjectLists = selected;
      values.debugProjectList = selected.map((file) => file.name).join('、').slice(0, 200);
      values.debugProjectListUrl = selected.length === 1 ? selected[0].url : '';
    }
    const changedPersonIds: string[] = [...new Set([
      values.debugStaffId !== current.values.debugStaffId ? values.debugStaffId : '',
      values.assistDebugStaffId !== current.values.assistDebugStaffId ? values.assistDebugStaffId : '',
      values.constructionStaffId !== current.values.constructionStaffId ? values.constructionStaffId : '',
    ].filter(Boolean))];
    if (changedPersonIds.length) {
      const people = await this.db
        .select({ id: staff.id, status: staff.status })
        .from(staff)
        .where(inArray(staff.id, changedPersonIds));
      if (
        people.length !== changedPersonIds.length ||
        people.some((person) => person.status !== 'active')
      ) {
        throw new BadRequestException('请选择启用中的实际执行人员');
      }
    }
    const assigned = row.currentNode === 'debugging' ? values.debugStaffId : '';
    const updated = await this.db
      .update(ticket)
      .set({
        deliveryFields: values,
        deliveryRevision: body.revision + 1,
        ...(matchedGridId !== undefined ? { gridId: matchedGridId } : {}),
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
    const staffIds = [...new Set([
      current.values.projectManagerStaffId, values.projectManagerStaffId,
      current.values.constructionStaffId, values.constructionStaffId,
      current.values.debugStaffId, values.debugStaffId,
      current.values.assistDebugStaffId, values.assistDebugStaffId,
    ].filter(Boolean))];
    const staffNames: Record<string, string> = staffIds.length
      ? Object.fromEntries((await this.db.select({ id: staff.id, name: staff.name })
          .from(staff).where(inArray(staff.id, staffIds))).map((person: { id: string; name: string }) => [person.id, person.name]))
      : {};
    await this.support.writeLog(
      id,
      'delivery_fields',
      describeDeliveryChanges(current.values, values, staffNames),
      operatorId,
    );
    if (!addressChanged && ['construction','debugging'].includes(row.currentNode ?? '')) {
      await this.debugNotifications?.queueCurrent(id, operatorId);
      await this.constructionNotifications?.queueCurrent(id, operatorId);
    }
    if (addressChanged && row.status === 'pending_project')
      await this.debugNotifications?.resendAssociationAddress(id, operatorId, addressManager);
    return this.get(id);
  }

  private async editableFieldsFor(
    id: string,
    operatorId: string,
    roles: string[] | undefined,
    row: TicketRow,
    values: DeliveryFieldValues,
  ): Promise<Set<DeliveryEditableField>> {
    if (!roles) return new Set(DELIVERY_EDITABLE_FIELDS);
    const manager = roles.some(role => DELIVERY_MANAGER_ROLES.includes(role));
    const staffId = (await this.deliveryPermissions?.resolveStaffIdByUserId(operatorId)) ?? null;
    const staffType = staffId && this.deliveryPermissions
      ? await this.deliveryPermissions.staffType(staffId)
      : null;
    const internal = !!staffType && INTERNAL_STAFF_TYPES.has(staffType);
    const permissions = (await this.deliveryPermissions?.permissionsForStaff(staffId, roles)) ??
      new Set<string>();
    if (!manager && !internal && permissions.size === 0)
      return new Set<DeliveryEditableField>();
    const externalDebugging = await isExternalDebugTicketById(this.db, id);
    const derivedDebugStaffId = values.debugStaffId ||
      (row.currentNode === 'debugging' ? row.handlerStaffId ?? '' : '');
    const derivedConstructionStaffId = values.constructionStaffId ||
      (row.currentNode === 'construction' &&
      ['pending_dispatch', 'pending_construction', 'pending_accept', 'accepted', 'appointed', 'in_progress'].includes(row.status)
        ? row.handlerStaffId ?? ''
        : '');
    return new Set(editableDeliveryFields({
      manager,
      internal,
      staffId,
      permissions,
      projectManagerStaffId: values.projectManagerStaffId,
      constructionStaffId: derivedConstructionStaffId,
      debugStaffId: derivedDebugStaffId,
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
    }));
  }

  private assertEditableFields(
    editable: Set<DeliveryEditableField>,
    values: DeliveryFieldValues,
    current: DeliveryFieldValues,
  ): void {
    const checks: Array<[DeliveryEditableField, boolean]> = [
      ['serviceLevel', values.serviceLevel !== current.serviceLevel],
      ['plannedConstructionStart', values.plannedConstructionStart !== current.plannedConstructionStart],
      ['plannedConstructionEnd', values.plannedConstructionEnd !== current.plannedConstructionEnd],
      ['constructionChecklistUrl', values.constructionChecklistUrl !== current.constructionChecklistUrl],
      ['parkingContact', values.parkingContactId !== current.parkingContactId || values.parkingContact !== current.parkingContact],
      ['parkingContactPhone', values.parkingContactPhone !== current.parkingContactPhone],
    ];
    for (const [field, changed] of checks) {
      if (changed && !editable.has(field))
        throw new ForbiddenException('当前角色无权修改' + DELIVERY_EDITABLE_FIELD_LABELS[field]);
    }
  }

  async fieldOptions(id: string, operatorId: string, roles: string[]): Promise<DeliveryFieldOptions> {
    await this.context(id);
    const manager = roles.some(role => DELIVERY_MANAGER_ROLES.includes(role));
    const staffId = await this.deliveryPermissions?.resolveStaffIdByUserId(operatorId);
    const staffType = staffId && this.deliveryPermissions
      ? await this.deliveryPermissions.staffType(staffId)
      : null;
    if (!manager && !(staffType && INTERNAL_STAFF_TYPES.has(staffType)))
      throw new ForbiddenException('无权读取人员选项');
    const rows = await this.db
      .select({ id: staff.id, name: staff.name })
      .from(staff)
      .where(and(eq(staff.status, 'active'), inArray(staff.staffType, [...INTERNAL_STAFF_TYPES])))
      .orderBy(asc(staff.name));
    return { staff: rows };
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
        summary: '施工派单结果回填，施工节点进入待施工',
        changes: buildTransitionChanges(row, { status: 'pending_construction' }, 'delivery'),
      }),
    });
    await this.debugNotifications?.queueCurrent(id, row.createdBy || '');
    await this.constructionNotifications?.queueCurrent(id, row.createdBy || '');
    return response(true, 'pending_construction', nextRevision);
  }

  async saveSource(id: string, input: unknown, operatorId: string): Promise<void> {
    const parsed = contractDeliverySourceSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '合同字段格式不正确');
    const rows = await this.db.select().from(contract).where(eq(contract.id, id)).limit(1);
    if (!rows.length) throw new NotFoundException('销售合同不存在');
    const current = readContractDeliverySource(rows[0].deliverySource);
    if (current.erpSource && parsed.data.acceptanceRequirement !== current.acceptanceRequirement)
      throw new ForbiddenException('ERP合同验收要求只能从ERP同步，不能在本地手动修改');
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
    const { project } = await this.context(id);
    if (!this.subsystemReader) throw new ServiceUnavailableException('正式子系统读取服务未配置');
    return (await this.subsystemReader.candidates(project, { pageSize: 100 })).items;
  }

  async createContext(id: string): Promise<DeliveryCreateContext> {
    const rows = await this.db.select().from(contract).where(eq(contract.id, id)).limit(1);
    const row = rows[0];
    if (!row) throw new NotFoundException('销售合同不存在');
    const source = readContractDeliverySource(row.deliverySource);
    const issues = erpContractRequirementIssues(source, row);
    if (issues.length)
      throw new BadRequestException('合同来源需完善：' + issues.join('；') + '，请核实ERP字段和业务选项');
    const debugMode = normalizeDebugMode(row.debugMode);
    if (!debugMode)
      throw new BadRequestException('合同调试要求不正确');
    return {
      contractId: row.id,
      contractNo: row.docNo,
      projectId: row.projectId,
      orderNo: row.orderNo,
      needConstruction: row.needConstruction,
      debugMode,
      source,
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
      .select({
        gridId: serviceGrid.id,
        staffId: staff.id,
        staffName: staff.name,
        staffStatus: staff.status,
        staffPlatformUserId: staff.platformUserId,
      })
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
    const matched = rows[0] ?? { gridId: null, staffId: null, staffName: null, staffStatus: null, staffPlatformUserId: null };
    if (!matched.staffId) return { gridId: matched.gridId, staffId: null, staffName: null };
    if (matched.staffStatus === 'active' && matched.staffPlatformUserId)
      return { gridId: matched.gridId, staffId: matched.staffId, staffName: matched.staffName };
    /* 网格负责人可能指向已停用的重复人员档案：同名唯一在岗且已绑定飞书账号的内部人员即同一人。 */
    const sameName: (typeof staff.$inferSelect)[] = matched.staffName
      ? await this.db.select().from(staff).where(and(
          eq(staff.name, matched.staffName),
          eq(staff.status, 'active'),
          eq(staff.staffType, 'internal_engineer'),
        )).limit(3)
      : [];
    const activePeople = sameName.filter((person) => Boolean(person.platformUserId));
    if (activePeople.length === 1)
      return { gridId: matched.gridId, staffId: activePeople[0].id, staffName: activePeople[0].name };
    return { gridId: matched.gridId, staffId: matched.staffId, staffName: matched.staffName };
  }

  async createSubsystem(
    id: string,
    input: unknown,
    operatorId: string,
  ): Promise<DeliverySubsystem> {
    void id; void input; void operatorId;
    throw new ForbiddenException('子系统正式档案只读，请由档案维护流程补齐；工单内新建尚未开放');
  }
}
