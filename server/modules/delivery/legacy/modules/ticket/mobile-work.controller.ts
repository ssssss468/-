import { Controller, ForbiddenException, Get, Header, Inject, Param, Query, Req, Optional } from '@nestjs/common';
import { DRIZZLE_DATABASE, NeedLogin, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { Request } from 'express';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import { staff, ticket } from '../../database/schema';
import { AcceptanceExecutionService } from './acceptance-execution.service';
import { BriefingService } from './briefing.service';
import { DebuggingExecutionService } from './debugging-execution.service';
import { DeliveryFieldsService } from './delivery-fields.service';
import { mobileWorkInfo, mobileWorkStaffIds, restrictMobileWorkInfoForExternal } from './mobile-work.info';
import { mobileTasks } from './mobile-work.tasks';
import { completedAssistTickets } from './mobile-work.assist';
import { TicketSupportService, type TicketRow, type TicketStatusView } from './ticket-support.service';
import type { DeliveryNodeStatus } from '@shared/delivery-source/node-status';
import { DeliverySurveyApprovalService } from '../../../survey-approval.service';
import { DebugReadinessService, type DebugReadiness } from '../../../debug-readiness.service';
import { mapConcurrent } from '../../../map-concurrent';
import { DeliveryPermissionService } from '../settings/delivery-permission.service';
import {
  isExternalDebugTicket,
  loadExternalDebugTicketFlag,
  providerDebugStaffIds,
  ticketDebugStaffIds,
} from './external-debug-ticket';
import { deliveryProviderButtons } from '@shared/delivery-source/ticket-actions';

const MANAGER_ROLES = ['aiservice_admin', 'delivery_manager'];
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
    actorStaffSource?: string | null,
  ): Promise<string[]> {
    if (row.ticketType !== 'delivery') return [];
    const actions: string[] = [];
    const resolvedStaffSource = actorStaffSource !== undefined
      ? actorStaffSource
      : actor
        ? (await this.db.select({ staffSource: staff.staffSource }).from(staff).where(eq(staff.id, actor)).limit(1))[0]?.staffSource ?? null
        : null;
    const internalActor = !!resolvedStaffSource && resolvedStaffSource !== 'construction_management';
    const buttons = deliveryProviderButtons(
      row,
      { manager, internal: internalActor, staffId: actor || null, permissions: perms },
      external,
    );
    if (buttons.constructionReview) {
      actions.push('construction:review');
    }
    if (
      row.needConstruction &&
      perms.has('delivery_construction:execute_any')
    ) {
      actions.push('construction:execute');
    }
    if (buttons.constructionTransfer) {
      actions.push('construction:transfer');
    }
    if (
      row.currentNode === 'debugging' &&
      (perms.has('delivery_debugging:execute_any') ||
        (external && perms.has('delivery_debugging:external_execute')))
    ) {
      actions.push('debugging:execute');
    }
    if (buttons.externalDebugReview) {
      actions.push('debugging:review');
    }
    if (buttons.debuggingTransfer) {
      actions.push('debugging:transfer');
    }
    return actions;
  }

  private async tasks(
    row: TicketRow,
    actor: string,
    user: string,
    statusView?: TicketStatusView,
    acceptanceContext?: Pick<import('@shared/delivery-source/delivery-fields').DeliveryFieldDocument, 'source' | 'values'>,
  ) {
    if (row.ticketType !== 'delivery') return [];
    const needAcceptance = !!row.projectId && !['pending_project', 'pending_dispatch'].includes(row.status);
    const [completed, statusMap, acceptanceItem]: [
      Set<string>,
      DeliveryNodeStatus[] | undefined,
      { id: string; label: string; complete: boolean; progress: string } | null,
    ] = await Promise.all([
      completedAssistTickets(this.db, [row], actor),
      statusView
        ? Promise.resolve(statusView.nodeStatuses ?? [])
        : this.support.nodeStatusesFor([row]).then(map => map.get(row.id)),
      needAcceptance ? this.acceptance.plannedTask(row.id, user, acceptanceContext) : Promise.resolve(null),
    ]);
    const tasks = mobileTasks(row, actor, completed.has(row.id), statusMap);
    if (acceptanceItem) {
      const node = statusMap?.find(status => status.node === 'acceptance');
      tasks.push({
        ...acceptanceItem,
        complete: node ? node.statusCode === 'completed' : acceptanceItem.complete,
        progress: node?.statusLabel ?? acceptanceItem.progress,
      });
    }
    return tasks;
  }

  @Get('context')
  @Header('Cache-Control', 'private, no-store')
  async context(@Req() req: Request) {
    const userId = req.userContext.userId;
    const staffId = await this.briefing.actor(userId);
    const person = staffId
      ? (await this.db.select({ name: staff.name, staffSource: staff.staffSource }).from(staff).where(eq(staff.id, staffId)).limit(1))[0]
      : undefined;
    const manager = !!req.userContext.roles?.some(role => MANAGER_ROLES.includes(role));
    return {
      userId,
      staffId: staffId ?? null,
      staffName: person?.name ?? null,
      canManage: manager,
      canCreate: !!person && person.staffSource !== 'construction_management',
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
    const [completed, statusViews] = await Promise.all([
      completedAssistTickets(this.db, rows, actor),
      this.support.statusViewsFor(rows),
    ]);
    const preloadedAcceptanceJobs=new Map<string,unknown>();
    for(const [id,view] of statusViews)if(view.acceptanceJob!==undefined)preloadedAcceptanceJobs.set(id,view.acceptanceJob);
    const acceptanceTasks=await this.acceptance.plannedTasks(rows,user,preloadedAcceptanceJobs);
    const statusMap=new Map<string, DeliveryNodeStatus[]>(
      [...statusViews].map(([id,view])=>[id,view.nodeStatuses??[]] as [string, DeliveryNodeStatus[]]),
    );
    const projected=await mapConcurrent(rows,4,async row=>{
      const tasks=mobileTasks(row,actor,completed.has(row.id),statusMap.get(row.id));
      const acceptance=acceptanceTasks.get(row.id);
      if(acceptance){
        const node=statusViews.get(row.id)?.nodeStatuses?.find(status=>status.node==='acceptance');
        tasks.push({...acceptance,complete:node?node.statusCode==='completed':acceptance.complete,progress:node?.statusLabel??acceptance.progress});
      }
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
    const items=await this.support.mapTicketItems(visible.map(item=>item.row),{includeReadiness:false,nodeStatuses:statusMap,statusViews});
    return visible.map(({row,tasks},index)=>{
      const item=items[index];
      const values = readDeliveryFieldValues(row.deliveryFields);
      return {
        id: row.id,
        ticketNo: row.ticketNo,
        contractNo: item.contractNo ?? null,
        displayStatus: item.displayStatus,
        nodeStatuses: statusMap.get(row.id) ?? [],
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
  async detail(
    @Param('id') id: string,
    @Req() req: Request,
    @Query('includeDetail') includeDetail?: string,
  ) {
    const user = req.userContext.userId;
    const withDetail = includeDetail !== '0';
    const [row, actorResult] = await Promise.all([
      this.support.getTicketOrThrow(id),
      this.briefing.actor(user),
    ]);
    const actor = actorResult ?? '';
    const manages = !!req.userContext.roles?.some(role => MANAGER_ROLES.includes(role));
    const [perms, external, statusViews, actorRows] = await Promise.all([
      this.permission.permissionsForStaff(actor || null, req.userContext.roles),
      loadExternalDebugTicketFlag(this.db, row.deliveryFields),
      this.support.statusViewsFor([row]),
      actor
        ? this.db.select({ staffSource: staff.staffSource }).from(staff).where(eq(staff.id, actor)).limit(1)
        : Promise.resolve([]),
    ]);
    const statusView = statusViews.get(row.id);
    const viewScope = this.viewScopeFor(row, perms, external);
    const actorSource = actorRows[0]?.staffSource ?? null;
    const internal = !!actorSource && actorSource !== 'construction_management';
    const readiness = row.currentNode === 'debugging' && this.readiness
      ? statusView?.readiness !== undefined
        ? statusView.readiness
        : await this.readiness.inspect(row)
      : null;
    const [availableActions, doc, surveyApproval] = await Promise.all([
      this.availableActions(row, perms, external, actor, manages, actorSource),
      this.fields.get(id, undefined, [], row, { displayStatus: statusView?.displayStatus, readiness }),
      internal && withDetail && row.contractId && this.surveyApprovals
        ? this.surveyApprovals.safeForContract(row.contractId)
        : Promise.resolve(internal ? null : undefined),
    ]);
    const tasks = await this.tasks(row, actor, user, statusView, { source: doc.source, values: doc.values });
    // 统一页面：管理员与有查看权限的人员可只读查看非本人工单（任务列表为空时前端只展示工单概览与详情）。
    if (!tasks.length && !manages && !viewScope) throw new ForbiddenException('未获分配本工单任务');
    const viewOnly = !tasks.length && !manages && viewScope;
    const displayStatus = statusView?.displayStatus ?? await this.support.displayStatusFor(row);
    const ids = mobileWorkStaffIds(row, doc.values);
    const staffIds = [...new Set([...Object.values(ids), doc.values.assistDebugStaffId].filter((value): value is string => !!value))];
    const readinessMap = statusView?.readiness !== undefined
      ? new Map<string, DebugReadiness | null>([[row.id, statusView.readiness ?? null]])
      : undefined;
    const [staffNames, debugging, detail] = await Promise.all([
      this.support.loadStaffNames(staffIds),
      tasks.some(({ id }) => id === 'debugging') ? this.debugging.state(id) : Promise.resolve(undefined),
      withDetail
        ? this.support.getTicketDetail(id, { row, statusViews, readinessMap })
        : Promise.resolve(undefined),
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
      info: (() => {
        const info = mobileWorkInfo(row, doc, staffNames, {
          debugging,
          canViewAcceptanceFiles: tasks.some(({ id }) => id === 'acceptance'),
          surveyApproval,
        });
        return internal ? info : restrictMobileWorkInfoForExternal(info);
      })(),
      context: {
        id: row.id,
        ticketNo: row.ticketNo,
        ticketType: row.ticketType,
        title: row.title,
        status: readiness && !readiness.protected ? readiness.status : row.status,
        displayStatus,
        currentNode: row.currentNode,
        needConstruction: row.needConstruction,
        checkinAt: row.checkinAt?.toISOString() ?? null,
      },
      detail: internal ? detail : undefined,
    };
  }
}
