import { Controller, ForbiddenException, Get, Header, Inject, Param, Req, Optional } from '@nestjs/common';
import { DRIZZLE_DATABASE, NeedLogin, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { Request } from 'express';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import { staff, ticket } from '../../database/schema';
import { AcceptanceExecutionService } from './acceptance-execution.service';
import { BriefingService } from './briefing.service';
import { DebuggingExecutionService } from './debugging-execution.service';
import { DeliveryFieldsService } from './delivery-fields.service';
import { mobileWorkInfo, mobileWorkStaffIds } from './mobile-work.info';
import { mobileTasks } from './mobile-work.tasks';
import { completedAssistTickets } from './mobile-work.assist';
import { TicketSupportService, type TicketRow } from './ticket-support.service';
import { DeliverySurveyApprovalService } from '../../../survey-approval.service';
import { DebugReadinessService } from '../../../debug-readiness.service';
import { mapConcurrent } from '../../../map-concurrent';
import { DeliveryPermissionService } from '../settings/delivery-permission.service';
import {
  isExternalDebugTicket,
  loadExternalDebugTicketFlag,
  providerDebugStaffIds,
  ticketDebugStaffIds,
} from './external-debug-ticket';

const MANAGER_ROLES = ['aiservice_admin', 'delivery_manager'];
const INTERNAL_STAFF_TYPES = new Set([
  'internal_engineer',
  'internal_service',
  'grid_staff',
  'construction_manager',
  'hq_dispatcher',
]);
const TRANSFERABLE_STATUSES = new Set([
  'pending_construction',
  'pending_subsystem',
  'pending_debug_approval',
  'pending_debugging',
  'pending_accept',
  'accepted',
  'appointed',
  'in_progress',
]);

export { mobileTasks } from './mobile-work.tasks';

@Controller(['api/delivery-migrated/mobile-work', 'openapi/employee/delivery-migrated/mobile-work'])
@NeedLogin()
export class MobileWorkController {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly briefing: BriefingService,
    private readonly support: TicketSupportService,
    private readonly fields: DeliveryFieldsService,
    private readonly acceptance: AcceptanceExecutionService,
    private readonly debugging: DebuggingExecutionService,
    private readonly permission: DeliveryPermissionService,
    @Optional() private readonly readiness?: DebugReadinessService,
    @Optional() private readonly surveyApprovals?: DeliverySurveyApprovalService,
  ) {}

  private viewScopeFor(row: TicketRow, perms: Set<string>, external = false): boolean {
    if (row.ticketType !== 'delivery') return false;
    if (row.needConstruction && perms.has('delivery_construction:view_all')) {
      return true;
    }
    if (perms.has('delivery_debugging:view_all')) return true;
    return external && perms.has('delivery_debugging:external_view');
  }

  private async availableActions(
    row: TicketRow,
    perms: Set<string>,
    external: boolean,
    actor: string,
    manager = false,
  ): Promise<string[]> {
    if (row.ticketType !== 'delivery') return [];
    const actions: string[] = [];
    const values = readDeliveryFieldValues(row.deliveryFields);
    const actorRow = actor
      ? (await this.db.select({ staffType: staff.staffType }).from(staff).where(eq(staff.id, actor)).limit(1))[0]
      : undefined;
    const internalActor = !!actorRow && INTERNAL_STAFF_TYPES.has(actorRow.staffType);
    const isProjectManager = internalActor && values.projectManagerStaffId === actor;
    const isAssignedInternalDebugger = internalActor && values.debugStaffId === actor;
    const canTransfer = TRANSFERABLE_STATUSES.has(row.status);
    if (
      row.currentNode === 'construction' &&
      perms.has('delivery_construction:review')
    ) {
      actions.push('construction:review');
    }
    if (
      row.needConstruction &&
      perms.has('delivery_construction:execute_any')
    ) {
      actions.push('construction:execute');
    }
    if (
      row.needConstruction &&
      canTransfer &&
      (manager || perms.has('delivery_construction:transfer'))
    ) {
      actions.push('construction:transfer');
    }
    if (
      row.currentNode === 'debugging' &&
      (perms.has('delivery_debugging:execute_any') ||
        (external && perms.has('delivery_debugging:external_execute')))
    ) {
      actions.push('debugging:execute');
    }
    if (
      external &&
      perms.has('delivery_debugging:external_review') &&
      row.status === 'pending_internal_acceptance'
    ) {
      actions.push('debugging:review');
    }
    if (
      row.dispatchMode !== 'none' &&
      canTransfer &&
      (
        manager ||
        (
          !(external && isProjectManager) &&
          (
            perms.has('delivery_debugging:transfer') ||
            (external && perms.has('delivery_debugging:external_transfer')) ||
            isProjectManager ||
            isAssignedInternalDebugger
          )
        )
      )
    ) {
      actions.push('debugging:transfer');
    }
    return actions;
  }

  private async tasks(row: TicketRow, actor: string, user: string) {
    if (row.ticketType !== 'delivery') return [];
    const readiness = this.readiness && row.currentNode === 'debugging' ? await this.readiness.inspect(row) : null;
    const completed = await completedAssistTickets(this.db, [row], actor);
    const tasks = mobileTasks(readiness && !readiness.protected ? { ...row, status: readiness.status } : row, actor, completed.has(row.id));
    if (row.projectId && !['pending_project', 'pending_dispatch'].includes(row.status)) {
      const item = await this.acceptance.plannedTask(row.id, user);
      if (item) tasks.push(item);
    }
    return tasks;
  }

  @Get('context')
  @Header('Cache-Control', 'private, no-store')
  async context(@Req() req: Request) {
    const userId = req.userContext.userId;
    const staffId = await this.briefing.actor(userId);
    const person = staffId
      ? (await this.db.select({ name: staff.name }).from(staff).where(eq(staff.id, staffId)).limit(1))[0]
      : undefined;
    return {
      userId,
      staffId: staffId ?? null,
      staffName: person?.name ?? null,
      canManage: !!req.userContext.roles?.some(role => ['aiservice_admin', 'delivery_manager'].includes(role)),
    };
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Req() req: Request) {
    const user = req.userContext.userId;
    const actor = await this.briefing.actor(user) ?? '';
    const perms = await this.permission.permissionsForStaff(
      actor || null,
      req.userContext.roles,
    );
    const acceptanceIds = await this.acceptance.candidateIds(user, actor);
    const assigned = actor ? [
      eq(ticket.handlerStaffId, actor),
      sql`${ticket.deliveryFields}->>'constructionStaffId'=${actor}`,
      sql`${ticket.deliveryFields}->>'debugStaffId'=${actor}`,
      sql`${ticket.deliveryFields}->>'assistDebugStaffId'=${actor}`,
    ] : [];
    // 管理员与非管理员共用同一页面：管理员看到全部交付工单（上限200条按创建时间倒序），普通用户仅本人关联工单或有权限的工单域。
    const manages = !!req.userContext.roles?.some(role => MANAGER_ROLES.includes(role));
    const viewAllDebugging = perms.has('delivery_debugging:view_all');
    const viewAllConstruction = perms.has('delivery_construction:view_all');
    const viewExternalDebugging = perms.has('delivery_debugging:external_view');
    const conditions: SQL[] = [...assigned];
    if (acceptanceIds.length) {
      conditions.push(inArray(ticket.id, acceptanceIds));
    }
    if (!manages && viewAllConstruction) {
      conditions.push(sql`${ticket.needConstruction} = true`);
    }
    if (!manages && viewExternalDebugging) {
      conditions.push(sql`EXISTS (SELECT 1 FROM ${staff} s WHERE s.staff_type = 'provider_engineer' AND (s.id::text = ${ticket.deliveryFields}->>'debugStaffId' OR s.id::text = ${ticket.deliveryFields}->>'assistDebugStaffId'))`);
    }
    const scope = manages || viewAllDebugging
      ? undefined
      : (conditions.length ? or(...conditions) : sql`false`);
    const rows = await this.db.select().from(ticket).where(
      and(eq(ticket.ticketType, 'delivery'), scope),
    ).orderBy(desc(ticket.createdAt)).limit(200);
    if(!rows.length)return [];
    const acceptanceTasks=await this.acceptance.plannedTasks(rows,user);
    const completed = await completedAssistTickets(this.db, rows, actor);
    const projected=await mapConcurrent(rows,4,async row=>{
      const readiness=this.readiness&&row.currentNode==='debugging'?await this.readiness.inspect(row):null;
      const tasks=mobileTasks(readiness&&!readiness.protected?{...row,status:readiness.status}:row,actor,completed.has(row.id));
      const acceptance=acceptanceTasks.get(row.id);
      if(acceptance)tasks.push(acceptance);
      return {row,tasks};
    });
    const externalProviders = viewExternalDebugging
      ? await providerDebugStaffIds(
          this.db,
          projected.flatMap(item => ticketDebugStaffIds(item.row.deliveryFields)),
        )
      : new Set<string>();
    const visible=projected.filter(item=>manages||item.tasks.length||this.viewScopeFor(item.row, perms, isExternalDebugTicket(item.row.deliveryFields, externalProviders)));
    if(!visible.length)return [];
    const items=await this.support.mapTicketItems(visible.map(item=>item.row),{includeReadiness:false});
    return visible.map(({row,tasks},index)=>{
      const item=items[index];
      const values = readDeliveryFieldValues(row.deliveryFields);
      return {
        id: row.id,
        ticketNo: row.ticketNo,
        projectName: item.projectName,
        serviceAddress: values.serviceAddress || row.serviceAddress,
        createdAt: row.createdAt.toISOString(),
        info: {
          parkingContact: values.parkingContact || row.contactName || null,
          plannedConstructionStart: values.plannedConstructionStart || null,
        },
        tasks,
      };
    });
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  async detail(@Param('id') id: string, @Req() req: Request) {
    const user = req.userContext.userId;
    const actor = await this.briefing.actor(user) ?? '';
    const row = await this.support.getTicketOrThrow(id);
    const perms = await this.permission.permissionsForStaff(
      actor || null,
      req.userContext.roles,
    );
    const manages = !!req.userContext.roles?.some(role => MANAGER_ROLES.includes(role));
    const tasks = await this.tasks(row, actor, user);
    const external = await loadExternalDebugTicketFlag(this.db, row.deliveryFields);
    const viewScope = this.viewScopeFor(row, perms, external);
    // 统一页面：管理员与有查看权限的人员可只读查看非本人工单（任务列表为空时前端只展示工单概览与详情）。
    if (!tasks.length && !manages && !viewScope) throw new ForbiddenException('未获分配本工单任务');
    const viewOnly = !tasks.length && !manages && viewScope;
    const availableActions = await this.availableActions(row, perms, external, actor, manages);

    const doc = await this.fields.get(id);
    const actorType = actor ? (await this.db.select({ staffType: staff.staffType }).from(staff).where(eq(staff.id, actor)).limit(1))[0]?.staffType ?? null : null;
    const internal = manages || ['internal_engineer', 'internal_service', 'grid_staff', 'construction_manager', 'hq_dispatcher'].includes(actorType ?? '');
    const surveyApproval = internal && row.contractId && this.surveyApprovals
      ? await this.surveyApprovals.safeForContract(row.contractId)
      : internal ? null : undefined;
    const readiness = this.readiness && row.currentNode === 'debugging' ? await this.readiness.inspect(row) : null;
    const ids = mobileWorkStaffIds(row, doc.values);
    const [staffNames, debugging] = await Promise.all([
      this.support.loadStaffNames([...new Set([...Object.values(ids), doc.values.assistDebugStaffId].filter((value): value is string => !!value))]),
      tasks.some(({ id }) => id === 'debugging') ? this.debugging.state(id) : undefined,
    ]);
    return {
      id: row.id,
      ticketNo: row.ticketNo,
      projectName: doc.projectName,
      serviceAddress: doc.values.serviceAddress || row.serviceAddress,
      createdAt: row.createdAt.toISOString(),
      tasks,
      viewOnly,
      availableActions,
      info: mobileWorkInfo(row, doc, staffNames, {
        debugging,
        canViewAcceptanceFiles: tasks.some(({ id }) => id === 'acceptance'),
        surveyApproval,
      }),
      context: {
        id: row.id,
        ticketNo: row.ticketNo,
        ticketType: row.ticketType,
        title: row.title,
        status: readiness && !readiness.protected ? readiness.status : row.status,
        currentNode: row.currentNode,
        needConstruction: row.needConstruction,
        checkinAt: row.checkinAt?.toISOString() ?? null,
      },
    };
  }
}
