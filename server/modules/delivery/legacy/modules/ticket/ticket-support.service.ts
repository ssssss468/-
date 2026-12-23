import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import { isParallelConstructionDebugging } from '@shared/delivery-source/debugging-execution';
import { deliveryNodeStatuses, deliveryTicketDisplayStatus, type DeliveryNodeStatus, type DeliveryTicketDisplayStatus } from '@shared/delivery-source/node-status';
import { contractDeliverySourceSchema } from '@shared/delivery-source/delivery-fields';
import {Optional} from '@nestjs/common';
import {DeliveryDirectoryService} from '../../../directory.service';
import {gridManagerId} from './grid-manager';
import { DebugReadinessService, type DebugReadiness } from '../../../debug-readiness.service';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, desc, eq, inArray, like, sql } from 'drizzle-orm';

import {
  contract,
  customer,
  serviceProject,
  serviceProvider,
  staff,
  sysParam,
  ticket,
  ticketDispatch,
  ticketExecRecord,
  ticketLog,
} from '../../database/schema';
import { getTicketStatusLabel } from '@shared/delivery-source/api.interface';
import type {
  AcceptMode,
  DeliveryNode,
  DispatchReason,
  DispatchRecord,
  ExecRecord,
  ExecRecordType,
  FaultReason,
  LocationAbnormal,
  SurveyConclusion,
  TicketDetail,
  TicketItem,
  TicketLogItem,
  TicketPriority,
  TicketSource,
  TicketStatus,
  TicketType,
  WarrantyState,
} from '@shared/delivery-source/api.interface';
import { buildTicketAudit, type TicketAuditChange } from '@shared/delivery-source/ticket-audit';
import {
  DEFAULT_RESPONSE_TIMEOUT_MINUTES,
  collectIds,
  isUniqueViolation,
  monthKey,
  toIsoString,
} from './ticket-utils';

export type TicketRow = typeof ticket.$inferSelect;
export type TicketExecRow = typeof ticketExecRecord.$inferSelect;
export type TicketDispatchRow = typeof ticketDispatch.$inferSelect;
export type TicketLogRow = typeof ticketLog.$inferSelect;

export interface TicketStatusView {
  displayStatus: DeliveryTicketDisplayStatus;
  nodeStatuses?: DeliveryNodeStatus[];
  readiness?: DebugReadiness | null;
  /** 已批量读取的验收任务参数，供列表任务投影复用，避免重复查询。 */
  acceptanceJob?: unknown;
}

const TICKET_NO_PREFIXES: Record<TicketType, string> = {
  survey: 'KC',
  delivery: 'SC',
  aftersales: 'SS',
};

const PROJECT_NO_PREFIX = 'PRJ';

interface NameMaps {
  projectName: Map<string, string>;
  customerName: Map<string, string>;
  staffName: Map<string, string>;
  providerName: Map<string, string>;
}

/**
 * 工单模块共享支撑：编号生成、日志落库、关联名称批量回填与实体映射。
 */
@Injectable()
export class TicketSupportService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
    @Optional()private readonly directory?:DeliveryDirectoryService,
    @Optional()private readonly readiness?:DebugReadinessService,
  ) {}

  async getTicketOrThrow(id: string): Promise<TicketRow> {
    const rows = await this.db.select().from(ticket).where(eq(ticket.id, id)).limit(1);
    const row = rows[0];
    if (!row) {
      throw new NotFoundException('工单不存在');
    }
    return row;
  }

  async writeLog(
    ticketId: string,
    action: string,
    content: string | null,
    operatorId: string | null,
    changes?: TicketAuditChange[],
  ): Promise<void> {
    await this.db.insert(ticketLog).values({
      ticketId,
      action,
      content: changes && changes.length ? buildTicketAudit(content ?? '', changes) : content,
      operator: operatorId,
    });
  }

  /** 按当月数量生成 3 位序号；唯一冲突时递增重试 */
  async runWithTicketNo<R>(
    ticketType: TicketType,
    run: (ticketNo: string) => Promise<R>,
  ): Promise<R> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const ticketNo = await this.nextTicketNo(ticketType, attempt);
      try {
        return await run(ticketNo);
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }
    throw new ConflictException('工单编号生成冲突，请稍后重试');
  }

  async runWithProjectNo<R>(run: (projectNo: string) => Promise<R>): Promise<R> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const projectNo = await this.nextProjectNo(attempt);
      try {
        return await run(projectNo);
      } catch (error) {
        if (!isUniqueViolation(error)) {
          throw error;
        }
      }
    }
    throw new ConflictException('项目编号生成冲突，请稍后重试');
  }

  private async nextTicketNo(ticketType: TicketType, extra: number): Promise<string> {
    const prefix = TICKET_NO_PREFIXES[ticketType];
    const ym = monthKey(new Date());
    const rows = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(ticket)
      .where(like(ticket.ticketNo, `${prefix}-${ym}-%`));
    const seq = (rows[0]?.total ?? 0) + 1 + extra;
    return `${prefix}-${ym}-${String(seq).padStart(3, '0')}`;
  }

  private async nextProjectNo(extra: number): Promise<string> {
    const ym = monthKey(new Date());
    const rows = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(serviceProject)
      .where(like(serviceProject.projectNo, `${PROJECT_NO_PREFIX}-${ym}-%`));
    const seq = (rows[0]?.total ?? 0) + 1 + extra;
    return `${PROJECT_NO_PREFIX}-${ym}-${String(seq).padStart(3, '0')}`;
  }

  /** 执行记录编号 EXR-YYYYMM-序号 */
  async nextExecRecordNo(): Promise<string> {
    const ym = monthKey(new Date());
    const rows = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(ticketExecRecord)
      .where(like(ticketExecRecord.recordNo, `EXR-${ym}-%`));
    const seq = (rows[0]?.total ?? 0) + 1;
    return `EXR-${ym}-${String(seq).padStart(3, '0')}`;
  }

  /** 派单记录编号 DSP-YYYYMM-序号 */
  async nextDispatchNo(): Promise<string> {
    const ym = monthKey(new Date());
    const rows = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(ticketDispatch)
      .where(like(ticketDispatch.dispatchNo, `DSP-${ym}-%`));
    const seq = (rows[0]?.total ?? 0) + 1;
    return `DSP-${ym}-${String(seq).padStart(3, '0')}`;
  }

  async getResponseTimeoutMinutes(): Promise<number> {
    const rows = await this.db
      .select({ paramValue: sysParam.paramValue })
      .from(sysParam)
      .where(eq(sysParam.paramKey, 'response_timeout_minutes'))
      .limit(1);
    const value = rows[0]?.paramValue;
    const parsed = value === undefined ? NaN : Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_RESPONSE_TIMEOUT_MINUTES;
  }

  async statusViewsFor(rows: TicketRow[]): Promise<Map<string, TicketStatusView>> {
    const result = new Map<string, TicketStatusView>();
    const delivery = rows.filter(row => row.ticketType === 'delivery');
    if (!delivery.length) return result;
    const ids = delivery.map(row => row.id);
    const contractIds = delivery.map(row => row.contractId).filter((id): id is string => !!id);
    const [snapshots, acceptanceJobs, contractRows] = await Promise.all([
      this.db.select({ ticketId: ticketExecRecord.ticketId, payload: ticketExecRecord.executionPayload })
        .from(ticketExecRecord)
        .where(and(inArray(ticketExecRecord.ticketId, ids), eq(ticketExecRecord.procedureName, '调试执行快照')))
        .orderBy(desc(ticketExecRecord.happenedAt), desc(ticketExecRecord.id)),
      this.db.select({ paramKey: sysParam.paramKey, paramValue: sysParam.paramValue })
        .from(sysParam)
        .where(inArray(sysParam.paramKey, ids.map(id => 'delivery-acceptance-task:' + id))),
      contractIds.length
        ? this.db.select({ id: contract.id, deliverySource: contract.deliverySource })
          .from(contract).where(inArray(contract.id, contractIds))
        : Promise.resolve([] as { id: string; deliverySource: unknown }[]),
    ]);
    const contractSources = new Map<string, unknown>();
    for (const item of contractRows) contractSources.set(item.id, item.deliverySource);
    const debugSnapshots = new Map<string, Record<string, unknown>>();
    for (const snapshot of snapshots) {
      if (debugSnapshots.has(snapshot.ticketId)) continue;
      const payload = snapshot.payload as { debugging?: unknown } | null;
      if (payload?.debugging && typeof payload.debugging === 'object' && !Array.isArray(payload.debugging)) {
        debugSnapshots.set(snapshot.ticketId, payload.debugging as Record<string, unknown>);
      }
    }
    const acceptanceRequirementFor = (row: TicketRow): string | null => {
      const raw = (row.deliveryFields ?? {}) as { manualSource?: unknown };
      if (raw.manualSource) {
        const parsed = contractDeliverySourceSchema.safeParse(raw.manualSource);
        if (parsed.success) return parsed.data.acceptanceRequirement;
      }
      const contractSource = row.contractId ? contractSources.get(row.contractId) : undefined;
      if (!contractSource) return null;
      const parsed = contractDeliverySourceSchema.safeParse(contractSource);
      return parsed.success ? parsed.data.acceptanceRequirement : null;
    };
    const acceptanceComplete = new Set<string>();
    const acceptanceJobsById = new Map<string, unknown>();
    for (const job of acceptanceJobs) {
      try {
        const parsed = JSON.parse(job.paramValue) as { state?: string };
        const ticketId = job.paramKey.slice('delivery-acceptance-task:'.length);
        acceptanceJobsById.set(ticketId, parsed);
        if (parsed.state === 'complete') acceptanceComplete.add(ticketId);
      } catch {
        // 无效的旧参数不影响工单列表
      }
    }
    let readinessMap = new Map<string, DebugReadiness>();
    if (this.readiness) {
      try {
        readinessMap = await this.readiness.inspectMany(delivery);
      } catch {
        readinessMap = new Map();
      }
    }
    for (const row of delivery) {
      const node = row.currentNode ?? '';
      const debugMode = normalizeDebugMode(row.dispatchMode);
      const parallel = isParallelConstructionDebugging(node, row.needConstruction, debugMode);
      const readiness = this.readiness && (node === 'debugging' || parallel)
        ? readinessMap.get(row.id) ?? null
        : null;
      const snapshot = debugSnapshots.get(row.id);
      const debugging = snapshot
        ? {
            receiptAt: typeof snapshot.receiptAt === 'string' ? snapshot.receiptAt : null,
            customerAt: typeof snapshot.customerAt === 'string' ? snapshot.customerAt : null,
            reviewRequired: typeof snapshot.reviewRequired === 'boolean' ? snapshot.reviewRequired : null,
            reviewResult: typeof snapshot.reviewResult === 'string' ? snapshot.reviewResult : null,
          }
        : null;
      const input = {
        status: row.status,
        currentNode: node,
        needConstruction: row.needConstruction,
        dispatchMode: row.dispatchMode,
        constructionExecution: row.constructionExecution,
        debugging,
        debuggingReadiness: readiness ? { ready: readiness.ready, status: readiness.status } : null,
        acceptanceComplete: acceptanceComplete.has(row.id),
        acceptanceRequirement: acceptanceRequirementFor(row),
      };
      result.set(row.id, {
        displayStatus: deliveryTicketDisplayStatus(input),
        nodeStatuses: deliveryNodeStatuses(input),
        readiness,
        acceptanceJob: acceptanceJobsById.get(row.id),
      });
    }
    return result;
  }

  async nodeStatusesFor(rows: TicketRow[]): Promise<Map<string, DeliveryNodeStatus[]>> {
    const result = new Map<string, DeliveryNodeStatus[]>();
    const views = await this.statusViewsFor(rows);
    for (const [id, view] of views) {
      if (view.nodeStatuses) result.set(id, view.nodeStatuses);
    }
    return result;
  }

  private fallbackDisplayStatus(row: TicketRow): DeliveryTicketDisplayStatus {
    return {
      code: row.status,
      label: getTicketStatusLabel(row.status, row.ticketType as TicketType, (row.currentNode as DeliveryNode | null) ?? null),
    };
  }

  async displayStatusesFor(rows: TicketRow[]): Promise<Map<string, DeliveryTicketDisplayStatus>> {
    const result = new Map<string, DeliveryTicketDisplayStatus>();
    const views = await this.statusViewsFor(rows);
    for (const row of rows) {
      const view = views.get(row.id);
      result.set(row.id, view?.displayStatus ?? this.fallbackDisplayStatus(row));
    }
    return result;
  }

  async displayStatusFor(row: TicketRow): Promise<DeliveryTicketDisplayStatus> {
    const statuses = await this.displayStatusesFor([row]);
    return statuses.get(row.id) ?? this.fallbackDisplayStatus(row);
  }

  async mapTicketItems(rows: TicketRow[],options:{includeReadiness?:boolean;nodeStatuses?:Map<string, DeliveryNodeStatus[]>;statusViews?:Map<string, TicketStatusView>;readinessMap?:Map<string, DebugReadiness|null>}={}): Promise<TicketItem[]> {
    if (rows.length === 0) {
      return [];
    }
    if(rows.some(r=>r.ticketType==='delivery'))await this.directory?.refreshGridReferences();
    const maps = await this.loadNameMaps(rows);
    const statusViews = options.statusViews ?? await this.statusViewsFor(rows);
    const statusMap = options.nodeStatuses ?? new Map(
      [...statusViews].map(([id, view]) => [id, view.nodeStatuses ?? []] as [string, DeliveryNodeStatus[]]),
    );
    const items = await Promise.all(rows.map(async (row: TicketRow) => {
      const item = this.toTicketItem(row, maps);
      const statusView = statusViews.get(row.id);
      item.displayStatus = statusView?.displayStatus ?? this.fallbackDisplayStatus(row);
      if (row.ticketType === 'delivery') item.nodeStatuses = statusMap.get(row.id) ?? [];
      if (row.ticketType === 'delivery' && row.currentNode === 'debugging') {
        const readiness = statusView?.readiness !== undefined
          ? statusView.readiness ?? null
          : options.readinessMap?.has(row.id)
            ? options.readinessMap.get(row.id) ?? null
            : options.includeReadiness !== false && this.readiness
              ? await this.readiness.inspect(row)
              : null;
        if (readiness && !readiness.protected) item.status = readiness.status;
      }
      return item;
    }));
    const deliveryIds = rows.map((row) => row.id);
    if (!deliveryIds.length) return items;
    const contextRows = await this.db
      .select({
        ticketId: ticket.id,
        projectId: serviceProject.id,
        projectName: serviceProject.name,
        projectManagerName: staff.name,
        contractNo: contract.docNo,
        source: contract.deliverySource,
        deliveryFields: ticket.deliveryFields,
      })
      .from(ticket)
      .leftJoin(contract, eq(contract.id, ticket.contractId))
      .leftJoin(
        serviceProject,
        sql`${serviceProject.id} = CASE WHEN ${ticket.status}='pending_project' THEN NULL ELSE ${ticket.projectId} END`,
      )
      .leftJoin(
        staff,
        sql`${staff.id} = ${gridManagerId}`,
      )
      .where(inArray(ticket.id, deliveryIds));
    const contexts = new Map(contextRows.map((value) => [value.ticketId, value]));
    return items.map((item) => {
      const context = contexts.get(item.id);
      if (!context) return item;
      const fields = context.deliveryFields;
      const serviceAddress = fields && typeof fields === 'object' && 'serviceAddress' in fields
        && typeof fields.serviceAddress === 'string' && fields.serviceAddress
        ? fields.serviceAddress : item.serviceAddress;
      const manual =
        fields && typeof fields === 'object' && 'manualSource' in fields
          ? fields.manualSource
          : null;
      const source = manual ?? context.source;
      const salesUserId =
        source &&
        typeof source === 'object' &&
        'salesUserId' in source &&
        typeof source.salesUserId === 'string'
          ? source.salesUserId
          : null;
      const salesName =
        source &&
        typeof source === 'object' &&
        'salesName' in source &&
        typeof (source as { salesName?: unknown }).salesName === 'string'
          ? (source as { salesName: string }).salesName
          : null;
      return {
        ...item,
        serviceAddress,
        projectId: context.projectId,
        projectName: context.projectName,
        projectManagerName: context.projectManagerName,
        contractNo: context.contractNo,
        salesUserId,
        salesName,
      };
    });
  }

  async getTicketDetail(
    id: string,
    options: {
      row?: TicketRow;
      statusViews?: Map<string, TicketStatusView>;
      readinessMap?: Map<string, DebugReadiness | null>;
    } = {},
  ): Promise<TicketDetail> {
    const row = options.row ?? await this.getTicketOrThrow(id);
    const items = await this.mapTicketItems([row], {
      statusViews: options.statusViews,
      readinessMap: options.readinessMap,
    });
    const base = items[0];

    const [dispatchRows, execRows, logRows] = await Promise.all([
      this.db
        .select()
        .from(ticketDispatch)
        .where(eq(ticketDispatch.ticketId, id))
        .orderBy(desc(ticketDispatch.createdAt)),
      this.db
        .select()
        .from(ticketExecRecord)
        .where(eq(ticketExecRecord.ticketId, id))
        .orderBy(desc(ticketExecRecord.happenedAt)),
      this.db
        .select()
        .from(ticketLog)
        .where(eq(ticketLog.ticketId, id))
        .orderBy(desc(ticketLog.createdAt)),
    ]);

    const staffIds = collectIds([
      ...dispatchRows.map((item: TicketDispatchRow) => item.fromStaffId),
      ...dispatchRows.map((item: TicketDispatchRow) => item.toStaffId),
      ...execRows.map((item: TicketExecRow) => item.staffId),
    ]);
    const staffMap = await this.loadStaffNames(staffIds);

    const [contractNo, surveyTicketNo] = await Promise.all([
      this.loadContractNo(row.contractId),
      this.loadTicketNo(row.surveyTicketId),
    ]);

    return {
      ...base,
      contractId: row.contractId,
      contractNo,
      surveyTicketId: row.surveyTicketId,
      surveyTicketNo,
      deviceIds: this.asStringArray(row.deviceIds),
      contactId: row.contactId,
      assistantStaffIds: this.asStringArray(row.assistantStaffIds),
      problemTypes: row.problemTypes,
      description: row.description,
      faultPhotos: this.asStringArray(row.faultPhotos),
      province: row.province,
      city: row.city,
      district: row.district,
      serviceAddress: row.serviceAddress,
      dispatchMode: row.ticketType === 'delivery' ? normalizeDebugMode(row.dispatchMode) : row.dispatchMode,
      gridId: row.gridId,
      needConstruction: row.needConstruction,
      firstResponseAt: toIsoString(row.firstResponseAt),
      firstResponseOvertime: row.firstResponseOvertime,
      respondNote: row.respondNote,
      checkinAt: toIsoString(row.checkinAt),
      checkoutAt: toIsoString(row.checkoutAt),
      actualStart: toIsoString(row.actualStart),
      actualEnd: toIsoString(row.actualEnd),
      workMinutes: row.workMinutes,
      effectiveMinutes: row.effectiveMinutes,
      isDirect: row.isDirect,
      faultReason: (row.faultReason as FaultReason | null) ?? null,
      solution: row.solution,
      chargeAmount: row.chargeAmount ?? null,
      customerSignUrl: row.customerSignUrl,
      reportUrl: row.reportUrl,
      rating: row.rating,
      surveyConclusion: (row.surveyConclusion as SurveyConclusion | null) ?? null,
      surveyReport: row.surveyReport,
      quoteAmount: row.quoteAmount ?? null,
      difficulty: row.difficulty,
      riskNote: row.riskNote,
      acceptMode: (row.acceptMode as AcceptMode | null) ?? null,
      acceptAt: toIsoString(row.acceptAt),
      dispatches: dispatchRows.map((item: TicketDispatchRow) =>
        this.toDispatchRecord(item, staffMap),
      ),
      execRecords: execRows.map((item: TicketExecRow) => this.toExecRecord(item, staffMap)),
      logs: logRows.map((item: TicketLogRow) => this.toLogItem(item)),
    };
  }

  private async loadContractNo(contractId: string | null): Promise<string | null> {
    if (!contractId) {
      return null;
    }
    const rows = await this.db
      .select({ docNo: contract.docNo })
      .from(contract)
      .where(eq(contract.id, contractId))
      .limit(1);
    return rows[0]?.docNo ?? null;
  }

  private async loadTicketNo(ticketId: string | null): Promise<string | null> {
    if (!ticketId) {
      return null;
    }
    const rows = await this.db
      .select({ ticketNo: ticket.ticketNo })
      .from(ticket)
      .where(eq(ticket.id, ticketId))
      .limit(1);
    return rows[0]?.ticketNo ?? null;
  }

  async loadStaffNames(ids: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    if (ids.length === 0) {
      return result;
    }
    const rows = await this.db
      .select({ id: staff.id, name: staff.name })
      .from(staff)
      .where(inArray(staff.id, ids));
    rows.forEach((row: { id: string; name: string }) => {
      result.set(row.id, row.name);
    });
    return result;
  }

  private async loadNameMaps(rows: TicketRow[]): Promise<NameMaps> {
    const projectIds = collectIds(rows.map((row: TicketRow) => row.projectId));
    const customerIds = collectIds(rows.map((row: TicketRow) => row.customerId));
    const staffIds = collectIds(rows.map((row: TicketRow) => row.handlerStaffId));
    const providerIds = collectIds(rows.map((row: TicketRow) => row.providerId));

    const [projectRows, customerRows, staffRows, providerRows] = await Promise.all([
      projectIds.length === 0
        ? Promise.resolve([] as { id: string; name: string }[])
        : this.db
            .select({ id: serviceProject.id, name: serviceProject.name })
            .from(serviceProject)
            .where(inArray(serviceProject.id, projectIds)),
      customerIds.length === 0
        ? Promise.resolve([] as { id: string; name: string }[])
        : this.db
            .select({ id: customer.id, name: customer.name })
            .from(customer)
            .where(inArray(customer.id, customerIds)),
      staffIds.length === 0
        ? Promise.resolve([] as { id: string; name: string }[])
        : this.db
            .select({ id: staff.id, name: staff.name })
            .from(staff)
            .where(inArray(staff.id, staffIds)),
      providerIds.length === 0
        ? Promise.resolve([] as { id: string; name: string }[])
        : this.db
            .select({ id: serviceProvider.id, name: serviceProvider.name })
            .from(serviceProvider)
            .where(inArray(serviceProvider.id, providerIds)),
    ]);

    const toMap = (list: { id: string; name: string }[]): Map<string, string> => {
      const map = new Map<string, string>();
      list.forEach((item: { id: string; name: string }) => map.set(item.id, item.name));
      return map;
    };

    return {
      projectName: toMap(projectRows),
      customerName: toMap(customerRows),
      staffName: toMap(staffRows),
      providerName: toMap(providerRows),
    };
  }

  private toTicketItem(row: TicketRow, maps: NameMaps): TicketItem {
    return {
      id: row.id,
      ticketNo: row.ticketNo,
      title: row.title,
      ticketType: row.ticketType as TicketType,
      source: (row.source as TicketSource | null) ?? null,
      status: row.status as TicketStatus,
      priority: row.priority as TicketPriority,
      projectId: row.projectId,
      projectName: row.projectId ? (maps.projectName.get(row.projectId) ?? null) : null,
      customerId: row.customerId,
      customerName: row.customerId ? (maps.customerName.get(row.customerId) ?? null) : null,
      contactName: row.contactName,
      serviceAddress: row.serviceAddress,
      contactPhone: row.contactPhone,
      handlerStaffId: row.handlerStaffId,
      handlerStaffName: row.handlerStaffId
        ? (maps.staffName.get(row.handlerStaffId) ?? null)
        : null,
      providerId: row.providerId,
      providerName: row.providerId ? (maps.providerName.get(row.providerId) ?? null) : null,
      currentNode: (row.currentNode as DeliveryNode | null) ?? null,
      expectAt: toIsoString(row.expectAt),
      appointmentAt: toIsoString(row.appointmentAt),
      inWarranty: (row.inWarranty as WarrantyState | null) ?? null,
      closedAt: toIsoString(row.closedAt),
      createdAt: row.createdAt.toISOString(),
      createdBy: row.createdBy ?? null,
    };
  }

  private toDispatchRecord(row: TicketDispatchRow, staffMap: Map<string, string>): DispatchRecord {
    return {
      id: row.id,
      dispatchNo: row.dispatchNo,
      ticketId: row.ticketId,
      opType: row.opType as DispatchRecord['opType'],
      operatorStaffId: row.operatorStaffId,
      operatorName: row.operatorName,
      fromStaffId: row.fromStaffId,
      fromStaffName: row.fromStaffId ? (staffMap.get(row.fromStaffId) ?? null) : null,
      toStaffId: row.toStaffId,
      toStaffName: row.toStaffId ? (staffMap.get(row.toStaffId) ?? null) : null,
      reason: (row.reason as DispatchReason | null) ?? null,
      reasonNote: row.reasonNote,
      scopeLevel: row.scopeLevel,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private toExecRecord(row: TicketExecRow, staffMap: Map<string, string>): ExecRecord {
    return {
      id: row.id,
      recordNo: row.recordNo,
      deliveryNode: ['construction', 'debugging', 'acceptance'].includes(row.deliveryNode ?? '')
        ? (row.deliveryNode as DeliveryNode)
        : null,
      executionPayload:
        row.executionPayload &&
        typeof row.executionPayload === 'object' &&
        !Array.isArray(row.executionPayload)
          ? Object.fromEntries(Object.entries(row.executionPayload).map(([key, value]) => [
              key,
              key === 'assistHours' && value && typeof value === 'object' && !Array.isArray(value)
                ? { ...value, note: '' }
                : value,
            ]))
          : null,
      ticketId: row.ticketId,
      staffId: row.staffId,
      staffName: row.staffId ? (staffMap.get(row.staffId) ?? null) : null,
      recordType: row.recordType as ExecRecordType,
      location: row.location,
      distanceMeters: row.distanceMeters,
      locationAbnormal: (row.locationAbnormal as LocationAbnormal | null) ?? null,
      photos: this.asStringArray(row.photos),
      checkoutType: (row.checkoutType as ExecRecord['checkoutType']) ?? null,
      procedureName: row.procedureName,
      actionName: row.actionName,
      actionResult: (row.actionResult as ExecRecord['actionResult']) ?? null,
      checkItemName: row.checkItemName,
      checkItemResult: row.checkItemResult,
      note: row.note,
      workMinutes: row.workMinutes,
      happenedAt: row.happenedAt.toISOString(),
    };
  }

  private toLogItem(row: TicketLogRow): TicketLogItem {
    return {
      id: row.id,
      ticketId: row.ticketId,
      action: row.action,
      content: row.content,
      operatorId: row.operator ?? null,
      operatorName: null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private asStringArray(value: unknown): string[] | null {
    if (!Array.isArray(value)) {
      return null;
    }
    return value.map((item: unknown) => String(item));
  }
}
