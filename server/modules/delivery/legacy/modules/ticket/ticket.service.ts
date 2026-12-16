import {Optional} from '@nestjs/common';
import {DeliveryDirectoryService} from '../../../directory.service';
import { Inject, Injectable } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';

import type {
  PageResponse,
  TicketDetail,
  TicketItem,
  TicketStatus,
  TicketType,
  WorkbenchStats,
} from '@shared/delivery-source/api.interface';
import { ticket } from '../../database/schema';
import { TicketSupportService, type TicketRow } from './ticket-support.service';
import { ticketColumnConditions } from './ticket-column-filters';
import { monthStart } from './ticket-utils';
import type { TicketListQueryDto } from './ticket.dto';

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
    @Optional()private readonly directory?:DeliveryDirectoryService,
  ) {}

  async listTickets(query: TicketListQueryDto): Promise<PageResponse<TicketItem>> {
    if(query.ticketType==='delivery')await this.directory?.refreshGridReferences();
    const page = query.page ?? DEFAULT_PAGE;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const conditions: SQL[] = ticketColumnConditions(query);
    const readinessFilter = query.ticketType === 'delivery' &&
      ['pending_subsystem', 'pending_debug_approval', 'pending_debugging'].includes(query.status ?? '');

    if (query.ticketType) {
      conditions.push(eq(ticket.ticketType, query.ticketType));
    }
    if (query.status && !readinessFilter) {
      conditions.push(
        query.ticketType === 'delivery'
          ? sql`(CASE
            WHEN ${ticket.status} IN ('closed','pending_follow_up','pending_settle') THEN 'completed'
            WHEN ${ticket.currentNode} = 'construction' AND ${ticket.status} IN ('pending_accept','accepted','appointed') THEN 'pending_construction'
            WHEN ${ticket.currentNode} = 'debugging' AND ${ticket.status} = 'pending_dispatch' THEN 'pending_subsystem'
            WHEN ${ticket.currentNode} = 'debugging' AND ${ticket.status} IN ('pending_accept','accepted','appointed','in_progress') THEN 'pending_debugging'
            WHEN ${ticket.currentNode} = 'debugging' AND ${ticket.status} = 'pending_acceptance' THEN 'pending_internal_acceptance'
            ELSE ${ticket.status} END) = ${query.status}`
          : eq(ticket.status, query.status),
      );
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
    if (readinessFilter) {
      const candidates = await this.db.select().from(ticket).where(where).orderBy(desc(ticket.createdAt));
      const projected = await this.support.mapTicketItems(candidates);
      const matching = projected.filter(item => item.status === query.status);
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

  async getTicketDetail(id: string): Promise<TicketDetail> {
    return this.support.getTicketDetail(id);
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
