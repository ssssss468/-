import {Optional, NotFoundException} from '@nestjs/common';
import {DeliveryDirectoryService} from '../../../directory.service';
import { Inject, Injectable } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import {
  LICENSE_APPLY_TYPE_FALLBACK,
  LICENSE_STATUS_LABEL,
  type TicketLicenseApplicationProgress,
  type TicketLicenseApplicationSummary,
} from '@shared/delivery-source/license.interface';
import { LicenseApprovalService } from '../subsystem/license-approval.service';

import type {
  MyCreatedTicketsResponse,
  PageResponse,
  TicketDetail,
  TicketItem,
  TicketNodeCounts,
  TicketStatus,
  TicketType,
  WorkbenchStats,
} from '@shared/delivery-source/api.interface';
import { contract, licenseApply, licenseFlowLog, staff, ticket } from '../../database/schema';
import { TicketSupportService, type TicketRow } from './ticket-support.service';
import { ticketColumnConditions } from './ticket-column-filters';
import { monthStart } from './ticket-utils';
import type { TicketListQueryDto } from './ticket.dto';
import {
  isExternalDebugTicket,
  providerDebugStaffIds,
  ticketDebugStaffIds,
} from './external-debug-ticket';

export interface DeliveryTicketAccess {
  all: boolean;
  construction: boolean;
  debugging: boolean;
  externalDebugging: boolean;
}

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const RECENT_TICKET_LIMIT = 5;

/** 未闭环状态（含待验收/待回访/待结算）都算待办 */
const pendingCount = (ticketType: TicketType): SQL<number> =>
  sql<number>`(count(*) filter (where ${ticket.ticketType} = ${ticketType}
    and ${ticket.status} not in (${'closed'}, ${'completed'}, ${'cancelled'})))::int`;

const statusCount = (status: TicketStatus): SQL<number> =>
  sql<number>`(count(*) filter (where ${ticket.status} = ${status}))::int`;

const closedSinceCount = (since: string): SQL<number> =>
  sql<number>`(count(*) filter (where ${ticket.status} in (${'closed'}, ${'completed'})
    and ${ticket.closedAt} >= ${since}))::int`;

const directClosedSinceCount = (since: string): SQL<number> =>
  sql<number>`(count(*) filter (where ${ticket.status} in (${'closed'}, ${'completed'})
    and ${ticket.closedAt} >= ${since}
    and ${ticket.isDirect} = true))::int`;

const respondedCount = sql<number>`(count(*) filter (
  where ${ticket.firstResponseAt} is not null))::int`;

const overtimeRespondedCount = sql<number>`(count(*) filter (
  where ${ticket.firstResponseOvertime} = true))::int`;

const totalCount = sql<number>`count(*)::int`;

const rate = (part: number, total: number): number =>
  total > 0 ? Math.round((part / total) * 1000) / 10 : 0;

/** 工单读取：列表、详情、工作台统计 */
@Injectable()
export class TicketService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
    private readonly support: TicketSupportService,
    private readonly licenseApproval: LicenseApprovalService,
    @Optional()private readonly directory?:DeliveryDirectoryService,
  ) {}

  async listTickets(
    query: TicketListQueryDto,
    access: DeliveryTicketAccess = {
      all: true,
      construction: true,
      debugging: true,
      externalDebugging: true,
    },
  ): Promise<PageResponse<TicketItem>> {
    if(query.ticketType==='delivery')await this.directory?.refreshGridReferences();
    const page = query.page ?? DEFAULT_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const hasNodeStatusFilter = !!(query.constructionStatus || query.debuggingStatus || query.acceptanceStatus);
    if (hasNodeStatusFilter && query.ticketType && query.ticketType !== 'delivery') {
      return { items: [], total: 0, page, pageSize };
    }
    const conditions: SQL[] = ticketColumnConditions(query);
    if (!access.all) {
      if (query.ticketType && query.ticketType !== 'delivery') {
        return { items: [], total: 0, page, pageSize };
      }
      const scope: SQL[] = [];
      if (access.construction) {
        scope.push(sql`${ticket.needConstruction} = true`);
      }
      if (access.debugging) {
        scope.push(sql`${ticket.dispatchMode} <> 'none' AND NOT EXISTS (
          SELECT 1 FROM ${staff}
          WHERE ${staff.staffType} = 'provider_engineer'
            AND (
              ${staff.id}::text = ${ticket.deliveryFields}->>'debugStaffId'
              OR ${staff.id}::text = ${ticket.deliveryFields}->>'assistDebugStaffId'
            )
        )`);
      }
      if (access.externalDebugging) {
        scope.push(sql`EXISTS (
          SELECT 1 FROM ${staff}
          WHERE ${staff.staffType} = 'provider_engineer'
            AND (
              ${staff.id}::text = ${ticket.deliveryFields}->>'debugStaffId'
              OR ${staff.id}::text = ${ticket.deliveryFields}->>'assistDebugStaffId'
            )
        )`);
      }
      conditions.push(eq(ticket.ticketType, 'delivery'));
      conditions.push(scope.length ? or(...scope)! : sql`false`);
    }
    const projectedStatusFilter =
      (query.ticketType === 'delivery' || (!query.ticketType && hasNodeStatusFilter)) &&
      (!!query.status || hasNodeStatusFilter);

    if (query.ticketType) {
      conditions.push(eq(ticket.ticketType, query.ticketType));
    } else if (hasNodeStatusFilter) {
      conditions.push(eq(ticket.ticketType, 'delivery'));
    }
    if (query.status && !projectedStatusFilter) {
      conditions.push(eq(ticket.status, query.status));
    }
    if (query.handlerStaffId) {
      conditions.push(or(eq(ticket.handlerStaffId, query.handlerStaffId),and(eq(ticket.needConstruction,true),sql`${ticket.deliveryFields}->>'debugStaffId' = ${query.handlerStaffId}`))!);
    }
    if (query.keyword?.trim()) {
      const pattern = `%${query.keyword.trim()}%`;
      const keywordCondition = or(
        ilike(ticket.ticketNo, pattern),
        ilike(ticket.title, pattern),
        ilike(ticket.contactName, pattern),
      );
      if (keywordCondition) {
        conditions.push(keywordCondition);
      }
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;
    if (projectedStatusFilter) {
      const candidates = await this.db.select().from(ticket).where(where).orderBy(desc(ticket.createdAt));
      const projected = await this.support.mapTicketItems(candidates as TicketRow[]);
      const nodeStatusFilters = [
        ['construction', query.constructionStatus],
        ['debugging', query.debuggingStatus],
        ['acceptance', query.acceptanceStatus],
      ] as const;
      const matching = projected.filter(item => {
        if (query.status && item.displayStatus?.code !== query.status) return false;
        for (const [node, expected] of nodeStatusFilters) {
          if (!expected) continue;
          const current = item.nodeStatuses?.find(status => status.node === node);
          if (current?.statusCode !== expected) return false;
        }
        return true;
      });
      return { items: matching.slice((page - 1) * pageSize, page * pageSize), total: matching.length, page, pageSize };
    }

    const [rows, countRows] = await Promise.all([
      this.db
        .select()
        .from(ticket)
        .where(where)
        .orderBy(desc(ticket.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db.select({ total: totalCount }).from(ticket).where(where),
    ]);

    const items = await this.support.mapTicketItems(rows as TicketRow[]);
    return {
      items,
      total: countRows[0]?.total ?? 0,
      page,
      pageSize,
    };
  }

  private myCreatedTicketConditions(userId: string, query: TicketListQueryDto): SQL[] {
    const conditions: SQL[] = [
      sql`(${ticket.createdBy}).user_id = ${userId}`,
      ...ticketColumnConditions(query),
    ];
    if (query.ticketType) {
      conditions.push(eq(ticket.ticketType, query.ticketType));
    }
    if (query.status) {
      conditions.push(eq(ticket.status, query.status));
    }
    if (query.keyword?.trim()) {
      const pattern = `%${query.keyword.trim()}%`;
      const keywordCondition = or(
        ilike(ticket.ticketNo, pattern),
        ilike(ticket.title, pattern),
        ilike(ticket.contactName, pattern),
      );
      if (keywordCondition) conditions.push(keywordCondition);
    }
    return conditions;
  }

  private async countMyCreatedTicketNodes(where: SQL | undefined): Promise<TicketNodeCounts> {
    const source = sql`COALESCE(
      NULLIF(${ticket.deliveryFields}->'manualSource', 'null'::jsonb),
      (SELECT ${contract.deliverySource} FROM ${contract} WHERE ${contract.id} = ${ticket.contractId})
    )`;
    const counts = await this.db
      .select({
        construction: sql<number>`(count(*) filter (where
          ${ticket.ticketType} <> 'delivery'
          or ${ticket.status} = 'cancelled'
          or ${ticket.needConstruction} = true))::int`,
        debugging: sql<number>`(count(*) filter (where
          ${ticket.ticketType} <> 'delivery'
          or ${ticket.status} = 'cancelled'
          or COALESCE(${ticket.dispatchMode}, '') <> 'none'))::int`,
        acceptance: sql<number>`(count(*) filter (where
          ${ticket.ticketType} <> 'delivery'
          or ${ticket.status} = 'cancelled'
          or COALESCE(${source}->>'acceptanceRequirement', '') not in ('none', '无需验收')))::int`,
      })
      .from(ticket)
      .where(where);
    return {
      construction: counts[0]?.construction ?? 0,
      debugging: counts[0]?.debugging ?? 0,
      acceptance: counts[0]?.acceptance ?? 0,
    };
  }

  async listMyCreatedTickets(
    userId: string,
    query: TicketListQueryDto,
  ): Promise<MyCreatedTicketsResponse> {
    const page = query.page ?? DEFAULT_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const where = and(...this.myCreatedTicketConditions(userId, query));
    const [rows, countRows, nodeCounts] = await Promise.all([
      this.db
        .select()
        .from(ticket)
        .where(where)
        .orderBy(desc(ticket.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db.select({ total: totalCount }).from(ticket).where(where),
      page === DEFAULT_PAGE ? this.countMyCreatedTicketNodes(where) : Promise.resolve(undefined),
    ]);
    const items = await this.support.mapTicketItems(rows as TicketRow[]);
    return {
      items,
      total: countRows[0]?.total ?? 0,
      page,
      pageSize,
      ...(nodeCounts ? { nodeCounts } : {}),
    };
  }

  async getTicketDetail(id: string): Promise<TicketDetail> {
    return this.support.getTicketDetail(id);
  }

  async listTicketLicenseApplications(ticketId: string): Promise<TicketLicenseApplicationSummary[]> {
    const rows = await this.db
      .select()
      .from(licenseApply)
      .where(sql`${licenseApply.applyPayload}->>'source_ticket_id' = ${ticketId}`)
      .orderBy(desc(licenseApply.createdAt));
    return rows.map(row => {
      const payload = (row.applyPayload ?? {}) as Record<string, unknown>;
      const applyTypeName = LICENSE_APPLY_TYPE_FALLBACK.find(option => option.id === row.applyTypeCode)?.name;
      return {
        id: row.id,
        licenseCode: row.licenseCode,
        applyType: applyTypeName ?? String(row.applyTypeCode),
        proName: row.proName,
        applyStatus: row.applyStatus === 1 && row.feishuStatus === 'APPROVED'
          ? '审批通过，待授权'
          : LICENSE_STATUS_LABEL[row.applyStatus] ?? String(row.applyStatus),
        applyStatusCode: row.applyStatus,
        feishuStatus: row.feishuStatus ?? null,
        applicantName: String(payload.applicant_name ?? ''),
        createdAt: row.createdAt.toISOString(),
      };
    });
  }

  async getTicketLicenseApplicationProgress(
    ticketId: string,
    applyId: string,
  ): Promise<TicketLicenseApplicationProgress> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(applyId)) {
      throw new NotFoundException('授权申请不存在或不属于当前工单');
    }
    const [row] = await this.db
      .select()
      .from(licenseApply)
      .where(and(
        eq(licenseApply.id, applyId),
        sql`${licenseApply.applyPayload}->>'source_ticket_id' = ${ticketId}`,
      ))
      .limit(1);
    if (!row) throw new NotFoundException('授权申请不存在或不属于当前工单');
    const [logs, progress] = await Promise.all([
      this.db
        .select()
        .from(licenseFlowLog)
        .where(eq(licenseFlowLog.applyId, applyId))
        .orderBy(asc(licenseFlowLog.occurredAt)),
      this.licenseApproval.progressNodes(applyId),
    ]);
    return {
      ...progress,
      logs: [
        {
          title: `提交申请（${row.licenseCode}）`,
          description: row.createdAt ? row.createdAt.toISOString().slice(0, 19).replace('T', ' ') : '',
        },
        ...logs.map(log => ({
          title: `${log.nodeName} · ${log.action}`,
          description: `${log.operatorName ?? ''} ${log.opinion ?? ''} ${
            log.occurredAt ? log.occurredAt.toISOString().slice(0, 19).replace('T', ' ') : ''
          }`.trim(),
        })),
      ],
    };
  }

  async canReadTicket(id: string, access: DeliveryTicketAccess, userId?: string): Promise<boolean> {
    if (access.all) return true;
    const rows = await this.db
      .select({
        createdBy: ticket.createdBy,
        ticketType: ticket.ticketType,
        needConstruction: ticket.needConstruction,
        currentNode: ticket.currentNode,
        dispatchMode: ticket.dispatchMode,
        deliveryFields: ticket.deliveryFields,
      })
      .from(ticket)
      .where(eq(ticket.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) return false;
    if (userId && row.createdBy === userId) return true;
    if (row.ticketType !== 'delivery') return false;
    if (access.construction && row.needConstruction) return true;
    const staffIds = ticketDebugStaffIds(row.deliveryFields);
    const providerIds = await providerDebugStaffIds(this.db, staffIds);
    const external = isExternalDebugTicket(row.deliveryFields, providerIds);
    if (access.debugging && row.dispatchMode && row.dispatchMode !== 'none' && !external) return true;
    if (access.externalDebugging && external) return true;
    return false;
  }

  async getWorkbenchStats(): Promise<WorkbenchStats> {
    const monthStartIso = monthStart(new Date()).toISOString();

    const statsRows = await this.db
      .select({
        surveyPending: pendingCount('survey'),
        deliveryPending: pendingCount('delivery'),
        aftersalesPending: pendingCount('aftersales'),
        inProgress: statusCount('in_progress'),
        pendingFollowUp: statusCount('pending_follow_up'),
        closedThisMonth: closedSinceCount(monthStartIso),
        directClosedThisMonth: directClosedSinceCount(monthStartIso),
        responded: respondedCount,
        overtimeResponded: overtimeRespondedCount,
      })
      .from(ticket);

    const stats = statsRows[0];
    const closedThisMonth = stats?.closedThisMonth ?? 0;
    const directClosedThisMonth = stats?.directClosedThisMonth ?? 0;
    const responded = stats?.responded ?? 0;
    const overtimeResponded = stats?.overtimeResponded ?? 0;

    const recentRows = await this.db
      .select()
      .from(ticket)
      .orderBy(desc(ticket.createdAt))
      .limit(RECENT_TICKET_LIMIT);
    const recentTickets = await this.support.mapTicketItems(recentRows as TicketRow[]);

    return {
      surveyPending: stats?.surveyPending ?? 0,
      deliveryPending: stats?.deliveryPending ?? 0,
      aftersalesPending: stats?.aftersalesPending ?? 0,
      inProgress: stats?.inProgress ?? 0,
      pendingFollowUp: stats?.pendingFollowUp ?? 0,
      closedThisMonth,
      directRate: rate(directClosedThisMonth, closedThisMonth),
      responseOvertimeRate: rate(overtimeResponded, responded),
      recentTickets,
    };
  }
}
