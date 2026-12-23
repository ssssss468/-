import { debugModeLabel } from '@shared/delivery-source/debug-mode';
import { ProviderAssignmentService } from './provider-assignment.service';
import { ProjectManagerNotificationService } from './project-manager-notification.service';
import { DebugTaskNotificationService } from './debug-task-notification.service';
import { AcceptanceExecutionService } from './legacy/modules/ticket/acceptance-execution.service';
import { DeliveryFieldsService } from './legacy/modules/ticket/delivery-fields.service';
import {
  associationGroupConfigSchema,
  type AssociationGroupConfig,
  projectChangeSchema,
} from '@shared/delivery-association';
import { DeliveryBotService } from './delivery-bot.service';
import {
  Injectable,
  Inject,
  OnModuleInit,
  OnModuleDestroy,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  AuthNPaasService,
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { DeliveryBaseReader } from './base-reader.service';
import { BaseRepository } from '../service-center/base.repository';
import { text, ids, type BaseRow } from '../service-center/base-value';
import { ticket, contract, sysParam, serviceProject, ticketExecRecord, ticketLog, staff, serviceGrid } from './legacy/database/schema';
import {
  readDeliveryFieldValues,
  readContractDeliverySource,
  ACCEPTANCE_REQUIREMENT_LABELS,
  type DeliveryFieldValues,
} from '@shared/delivery-source/delivery-fields';
import { TICKET_STATUS_LABELS, getTicketStatusLabel, type TicketStatus, type DeliveryNode } from '@shared/delivery-source/api.interface';
import { SubsystemAssociationService } from './legacy/modules/ticket/subsystem-association.service';
import { projectAddressInfo } from '../service-center/subsystem-project';
import { channelCountSchema, parkingSpaceCountSchema } from '@shared/subsystem-management';
import { debugPreparationMissing, isDebugPreparationComplete, isExternalDebugStaff } from './debug-preparation';
import { DebugReadinessService } from './debug-readiness.service';
import { staffForEmployee } from '../employee-auth/employee-actor';
import { hasDebugExecution } from './debug-readiness.service';
import { buildTicketAudit, buildTransitionChanges, type TicketAuditChange } from '@shared/delivery-source/ticket-audit';
import { buildDeliveryFieldChanges } from './legacy/modules/ticket/delivery-change-log';
import { TtlCache } from '../../common/ttl-cache';
const CONFIG = 'delivery-project-associator',
  key = (id: string) => 'delivery-project-association:' + id;
const normalizeAddress = (address: string): string =>
  address.normalize('NFKC').replace(/[\s，,。.;；、]/g, '').toLowerCase();
const addressMatches = (serviceAddress: string, projectAddress: string): boolean => {
  if (!serviceAddress || !projectAddress) return false;
  if (serviceAddress === projectAddress) return true;
  const [shorter, longer] = serviceAddress.length <= projectAddress.length
    ? [serviceAddress, projectAddress]
    : [projectAddress, serviceAddress];
  return shorter.length >= 4 && longer.includes(shorter);
};
const configSchema = z
  .object({
    userId: z.string().regex(/^\d+$/),
    name: z.string().trim().min(1).max(100),
    email: z.email(),
  })
  .strict();
/** 私聊模式：与历史存储结构 {userId,name,email} 完全一致；target:'user' 仅为显式写法，不落库。 */
const userConfigSchema = configSchema.extend({ target: z.literal('user').optional() });
type UserConfig = z.infer<typeof configSchema>;
const setConfigSchema = z.union([associationGroupConfigSchema, userConfigSchema]);
const initial = { userId: '1879439246345450', name: '苏柳方', email: 'suliufang@akeparking.cn' };
type Job = {
  mode?: 'grid-preparation';
  gridStaffId?: string;
  gridId?: string;
  attempts?: number;
  nextAttemptAt?: string;
  target?: 'group';
  chatId?: string;
  userId?: string;
  name: string;
  email?: string;
  completionCard?: 'sent' | 'failed';
  state: 'pending' | 'complete' | 'voided';
  voidReason?: string;
  card: 'pending' | 'sending' | 'sent' | 'failed';
  messageId?: string;
  cardError?: string;
  addressSeq?: number;
  projectRecordId?: string;
  changeSequence?: number;
  changeReason?: string;
  completedAt?: string;
  completedBy?: string;
};
const baseUrl = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
const operatorInfoInput = z.object({
  revision: z.number().int().nonnegative(),
  operatorInfo: z.string().trim().min(1, '请填写运营/使用方').max(2000, '运营/使用方最多2000字'),
}).strict();
const operatorEditableStatuses = [
  'pending_project', 'pending_dispatch', 'pending_construction', 'pending_subsystem',
  'pending_debug_approval', 'pending_debugging', 'pending_accept', 'accepted', 'appointed', 'in_progress',
];
const gridAssociationStatuses = ['pending_dispatch', 'pending_construction', 'pending_debug_approval'] as const;
@Injectable()
export class ProjectAssociationService implements OnModuleInit, OnModuleDestroy {
  private readonly projectListCache = new TtlCache<{ id: string; name: string; address: string }[]>(60_000);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  onModuleInit() {
    this.timer = setInterval(() => void this.retryPending(), 60000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
  private async retryPending() {
    if (this.running) return;
    this.running = true;
    try {
      const c = await this.config();
      const missing = await this.db
        .select()
        .from(ticket)
        .where(
          sql`${ticket.status}='pending_project' AND NOT EXISTS(SELECT 1 FROM ${sysParam} WHERE ${sysParam.paramKey}=${'delivery-project-association:'} || ${ticket.id}::text)`,
        )
        .limit(10);
      for (const row of missing) if (row.createdBy) await this.queue(row.id, row.createdBy);
      const rows = await this.db
        .select()
        .from(sysParam)
        .where(
          sql`${sysParam.paramKey} LIKE ${'delivery-project-association:%'} AND ((${sysParam.paramValue}::jsonb->>'state'='pending' AND ${sysParam.paramValue}::jsonb->>'card'<>'sent') OR (${sysParam.paramValue}::jsonb->>'state'='complete' AND COALESCE(${sysParam.paramValue}::jsonb->>'completionCard','')<>'sent' AND ${sysParam.paramValue}::jsonb->>'messageId' IS NOT NULL))`,
        )
        .limit(100);
      for (const row of rows) {
        try {
          const job = JSON.parse(row.paramValue) as Job;
          if (job.state === 'voided') continue;
          if (job.target === 'group' && c.target !== 'group') continue;
          if (job.state === 'complete') {
            if (job.completionCard !== 'sent') await this.refreshCard(row.paramKey.slice(29));
          } else if (
            job.card !== 'sent' &&
            (job.attempts ?? 0) < 5 &&
            (!job.nextAttemptAt || Date.parse(job.nextAttemptAt) < Date.now())
          )
            await this.notify(row.paramKey.slice(29), row.createdBy || '');
        } catch {
          /* 单个任务异常不阻塞本轮巡检，下一轮继续处理。 */
        }
      }
    } catch {
      /* Retry state remains persisted for the next cycle. */
    } finally {
      this.running = false;
    }
  }

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly base: DeliveryBaseReader,
    private readonly bot: DeliveryBotService,
    private readonly auth: AuthNPaasService,
    private readonly providers: ProviderAssignmentService,
    private readonly managerNotifications: ProjectManagerNotificationService,
    private readonly debugNotifications: DebugTaskNotificationService,
    private readonly acceptance: AcceptanceExecutionService,
    private readonly deliveryFields: DeliveryFieldsService,
    @Optional() private readonly subsystems?: SubsystemAssociationService,
    @Optional() private readonly readiness?: DebugReadinessService,
    @Optional() private readonly archiveBase?: BaseRepository,
  ) {}
  async config() {
    const [r] = await this.db.select().from(sysParam).where(eq(sysParam.paramKey, CONFIG));
    const value = r ? JSON.parse(r.paramValue) : initial;
    return value.target === 'group' ? value : configSchema.parse(value);
  }
  async setConfig(input: unknown, userId: string) {
    const value = setConfigSchema.safeParse(input);
    if (!value.success)
      throw new BadRequestException(
        typeof input === 'object' &&
        input &&
        'target' in input &&
        input.target === 'group'
          ? '请填写机器人群名称与有效群ID（oc_开头）'
          : '请填写指定办理人的姓名、妙搭用户ID和飞书邮箱',
      );
    // 私聊配置沿用原存储结构（不写 target），既有配置数据、待办任务格式与前端设置页均不受影响。
    let data: AssociationGroupConfig | UserConfig = value.data;
    if (value.data.target !== 'group') {
      const user: z.infer<typeof userConfigSchema> = { ...value.data };
      delete user.target;
      data = user;
    }
    await this.db
      .insert(sysParam)
      .values({ paramKey: CONFIG, paramValue: JSON.stringify(data), createdBy: userId })
      .onConflictDoUpdate({
        target: sysParam.paramKey,
        set: { paramValue: JSON.stringify(data), updatedBy: userId, updatedAt: new Date() },
      });
    return data;
  }
  async queue(id: string, operator: string) {
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    const gridPreparation = row?.needConstruction && row.dispatchMode !== 'none';
    const values = readDeliveryFieldValues(row?.deliveryFields);
    // 无需调试工单的关联项目仍由项目负责人（网格员）负责；需要调试时才由本单调试人员负责，
    // 建单未指定调试人员时退回项目负责人。
    const needsDebug = !!row && row.dispatchMode !== 'none';
    const assigneeStaffId = needsDebug
      ? (values.debugStaffId || values.projectManagerStaffId)
      : values.projectManagerStaffId;
    const job: Job = {
      ...(gridPreparation ? { mode: 'grid-preparation' as const } : {}),
      gridStaffId: assigneeStaffId || undefined,
      gridId: row?.gridId ?? undefined,
      name: needsDebug && values.debugStaffId ? '本单调试人员' : '本单项目负责人',
      state: 'pending',
      card: 'pending',
    };
    await this.db
      .insert(sysParam)
      .values({ paramKey: key(id), paramValue: JSON.stringify(job), createdBy: operator })
      .onConflictDoNothing();
    await this.notify(id, operator);
  }
  private async job(id: string) {
    const [r] = await this.db
      .select()
      .from(sysParam)
      .where(eq(sysParam.paramKey, key(id)));
    if (!r) throw new BadRequestException('本工单没有待关联项目任务');
    return JSON.parse(r.paramValue) as Job;
  }
  /**
   * 幽灵卡防护：任务对应的工单已删除或已不在待关联项目状态时，把任务标记作废并收回已发卡片，
   * 返回是否已作废。工单被删除时跳过写日志（日志外键依赖工单存在）。
   */
  private async voidIfDoomed(id: string, job: Job, operator = 'system'): Promise<Job> {
    if (job.state === 'voided') return job;
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (row && (row.status === 'pending_project' ||
      (job.mode === 'grid-preparation' && !['cancelled', 'completed', 'closed'].includes(row.status)))) return job;
    // 上一次读取待办时，另一请求可能仍在提交项目关联。
    const latest = await this.job(id);
    if (latest.state === 'voided' || (row && latest.state === 'complete')) return latest;
    const reason = !row
      ? '工单已删除，关联任务自动作废'
      : `工单已离开待关联项目状态（当前状态：${TICKET_STATUS_LABELS[row.status as TicketStatus] ?? row.status}），关联任务自动作废`;
    const marked: Job = { ...latest, state: 'voided', voidReason: reason };
    const claimed = await this.db
      .update(sysParam)
      .set({ paramValue: JSON.stringify(marked), updatedBy: operator, updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, key(id)), eq(sysParam.paramValue, JSON.stringify(latest))))
      .returning({ id: sysParam.id });
    if (!claimed.length) return this.job(id);
    if (latest.messageId) {
      try {
        await this.bot.updateCard(latest.messageId, {
          header: {
            template: 'grey',
            title: { tag: 'plain_text', content: '交付工单：关联任务已作废' },
          },
          elements: [
            {
              tag: 'div',
              text: {
                tag: 'plain_text',
                content: reason,
              },
            },
          ],
        });
        marked.completionCard = 'sent';
      } catch {
        /* 卡片收回失败不阻塞作废：任务已标记 voided，不会再补发 */
      }
      await this.db
        .update(sysParam)
        .set({ paramValue: JSON.stringify(marked), updatedAt: new Date() })
        .where(eq(sysParam.paramKey, key(id)));
    }
    if (row) {
      await this.db.insert(ticketLog).values({
        ticketId: id,
        action: 'project_association_voided',
        content: reason,
        operator,
      });
    }
    return marked;
  }
  private async member(job: Job, user: string) {
    if (job.mode === 'grid-preparation' || job.gridStaffId) {
      if (!job.gridStaffId) return false;
      const [person] = await this.db.select().from(staff).where(eq(staff.id, job.gridStaffId));
      return person?.status === 'active' && person.platformUserId === user;
    }
    if (job.target !== 'group') return job.userId === user;
    if (!job.chatId) return false;
    const [id] = await this.auth.getBatchLarkUserIds([user]);
    return !!id && (await this.bot.groupMember(job.chatId, id));
  }
  private async allow(job: Job, user: string, roles: string[], row?: typeof ticket.$inferSelect) {
    if (
      (await this.member(job, user)) ||
      roles.some((r) => ['aiservice_admin', 'delivery_manager'].includes(r))
    )
      return;
    if (row && await this.debugAssociationAccess(row, user)) return;
    throw new ForbiddenException('仅本任务办理人或管理人员可办理关联');
  }
  private async debugAssociationAccess(row: typeof ticket.$inferSelect | undefined, user: string) {
    if (!row || row.ticketType !== 'delivery' || row.dispatchMode === 'none') return false;
    const values = readDeliveryFieldValues(row.deliveryFields);
    const assigned = values.debugStaffId || (row.currentNode === 'debugging' ? row.handlerStaffId : null);
    if (!assigned) return false;
    const [assignedPerson] = await this.db.select().from(staff)
      .where(eq(staff.id, assigned)).limit(1);
    const [actor] = await this.db.select().from(staff)
      .where(and(staffForEmployee(user), eq(staff.status, 'active'))).limit(1);
    if (!assignedPerson || !actor) return false;
    if (actor.id === values.projectManagerStaffId) return true;
    return actor.id === assigned && !isExternalDebugStaff(assignedPerson);
  }
  private async hasDebugExecutionRecord(id: string) {
    const records = await this.db.select({ payload: ticketExecRecord.executionPayload, recordType: ticketExecRecord.recordType })
      .from(ticketExecRecord)
      .where(and(eq(ticketExecRecord.ticketId, id), eq(ticketExecRecord.deliveryNode, 'debugging')));
    return records.some(record => {
      const payload = record.payload as Record<string, unknown> | null;
      if (payload?.debugging) return hasDebugExecution(payload);
      return ['checkin', 'checkout', 'procedure'].includes(record.recordType);
    });
  }

  private async canEditOperator(row: typeof ticket.$inferSelect, user: string, manager: boolean) {
    const values = readDeliveryFieldValues(row.deliveryFields);
    if (row.ticketType !== 'delivery' || row.dispatchMode === 'none' ||
      !['project', 'construction', 'debugging'].includes(row.currentNode ?? '') ||
      !operatorEditableStatuses.includes(row.status) ||
      await this.hasDebugExecutionRecord(row.id))
      return false;
    if (manager) return true;
    const [actor] = await this.db.select().from(staff)
      .where(and(staffForEmployee(user), eq(staff.status, 'active'))).limit(1);
    if (!actor) return false;
    if (actor.id === values.projectManagerStaffId) return true;
    const assigned = values.debugStaffId || row.handlerStaffId || '';
    if (!assigned) return false;
    const [assignedPerson] = await this.db.select().from(staff)
      .where(eq(staff.id, assigned)).limit(1);
    return !!assignedPerson && actor.id === assigned && !isExternalDebugStaff(assignedPerson);
  }
  async authorizeGridTask(id: string, user: string, roles: string[] = []) {
    const job = await this.job(id);
    if (job.mode !== 'grid-preparation' || !['pending', 'complete'].includes(job.state))
      throw new ForbiddenException('本工单未开放网格关联办理');
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    await this.allow(job, user, roles, row);
    if (!row || row.ticketType !== 'delivery' || !row.needConstruction || row.dispatchMode === 'none' ||
      ['cancelled', 'completed', 'closed'].includes(row.status))
      throw new ConflictException('工单当前不可办理网格关联');
    if ((job.state === 'pending' && (row.projectId ||
        (row.status !== 'pending_project' &&
          !(job.mode === 'grid-preparation' &&
            gridAssociationStatuses.includes(row.status as typeof gridAssociationStatuses[number]))))) ||
      (job.state === 'complete' && (!row.projectId || !job.projectRecordId)))
      throw new ConflictException('网格关联待办与工单进度不一致，请核实后重试');
    if (job.state === 'complete') {
      const [project] = await this.db.select().from(serviceProject).where(eq(serviceProject.id, row.projectId!));
      if (!project || project.source !== 'target_base:' + job.projectRecordId)
        throw new ConflictException('工单项目已变化，请核实网格关联待办');
    }
    // 办理人由待办锁定的调试人员担任（转派后指向新调试人员），不再要求必须是服务地址网格员；
    // 项目筛选仍限定在本单服务地址对应的网格内。
    if (!job.gridId)
      throw new ConflictException('服务地址未匹配到网格，请联系管理员核实关联待办');
    return { row, job, gridId: job.gridId };
  }
  /** 新建关联档案授权：网格准备期沿用网格待办校验；其余关联流程按待办与工单授权且不限网格。 */
  async archiveCreationContext(id: string, user: string, roles: string[] = []) {
    const job = await this.job(id);
    if (job.mode === 'grid-preparation')
      return { ...(await this.authorizeGridTask(id, user, roles)), gridScoped: true };
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!row || row.ticketType !== 'delivery' || ['cancelled', 'completed', 'closed'].includes(row.status))
      throw new ConflictException('工单当前不可办理项目关联');
    await this.allow(job, user, roles, row);
    if (job.state !== 'pending')
      throw new ConflictException(job.state === 'complete' ? '工单已关联项目，不能继续新建项目' : '关联任务已结束，不能继续办理');
    if (row.projectId)
      throw new ConflictException('工单已关联项目，不能继续新建项目');
    return { row, job, gridId: undefined as string | undefined, gridScoped: false };
  }
  async gridReferences(id: string, user: string, roles: string[] = []) {
    const context = await this.authorizeGridTask(id, user, roles);
    if (!context.gridId) return [];
    const [grid] = await this.db.select().from(serviceGrid)
      .where(and(eq(serviceGrid.id, context.gridId), eq(serviceGrid.status, 'active')));
    return grid && /^BASE-rec[a-zA-Z0-9]+$/.test(grid.gridNo) ? [grid.gridNo.slice(5)] : [];
  }
  private async userGridReferences(user: string): Promise<string[]> {
    const [actor] = await this.db.select().from(staff)
      .where(and(staffForEmployee(user), eq(staff.status, 'active'))).limit(1);
    if (!actor) return [];
    const ownerFilter = actor.gridId
      ? or(eq(serviceGrid.staffId, actor.id), eq(serviceGrid.backupStaffId, actor.id), eq(serviceGrid.id, actor.gridId))
      : or(eq(serviceGrid.staffId, actor.id), eq(serviceGrid.backupStaffId, actor.id));
    const rows = await this.db.select({ gridNo: serviceGrid.gridNo }).from(serviceGrid)
      .where(and(eq(serviceGrid.status, 'active'), ownerFilter));
    return rows.map(row => row.gridNo)
      .filter(no => /^BASE-rec[a-zA-Z0-9]+$/.test(no))
      .map(no => no.slice(5));
  }
  private async ticketGridReferences(id: string): Promise<string[]> {
    const [row] = await this.db.select({ gridId: ticket.gridId }).from(ticket)
      .where(eq(ticket.id, id)).limit(1);
    const [jobRecord] = await this.db.select().from(sysParam).where(eq(sysParam.paramKey, key(id)));
    let jobGridId: string | undefined;
    try {
      jobGridId = jobRecord ? (JSON.parse(jobRecord.paramValue) as Job).gridId : undefined;
    } catch {
      jobGridId = undefined;
    }
    const gridId = jobGridId || row?.gridId;
    if (!gridId) return [];
    const [grid] = await this.db.select().from(serviceGrid)
      .where(and(eq(serviceGrid.id, gridId), eq(serviceGrid.status, 'active')));
    return grid && /^BASE-rec[a-zA-Z0-9]+$/.test(grid.gridNo) ? [grid.gridNo.slice(5)] : [];
  }
  /** 下拉与保存共用同一网格范围：管理员不限（null）；其余按本人负责网格，本人无网格时回退本单网格。 */
  async scopeGridReferences(id: string, user: string, roles: string[] = []): Promise<string[] | null> {
    if (roles.includes('aiservice_admin')) return null;
    const own = await this.userGridReferences(user);
    if (own.length) return own;
    return this.ticketGridReferences(id);
  }
  async assertGridProject(id: string, user: string, roles: string[], project: BaseRow) {
    const context = await this.authorizeGridTask(id, user, roles);
    if (roles.includes('aiservice_admin')) return context;
    const references = (await this.scopeGridReferences(id, user, roles)) ?? [];
    const projectGrids = ids(project.fields['所属服务网格']);
    if (project.fields['演示数据'] === true || projectGrids.length !== 1 ||
      !references.includes(projectGrids[0]))
      throw new ForbiddenException('只能关联本人负责网格内的正式项目');
    return context;
  }
  async get(id: string, user: string, roles: string[]) {
    const [r] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!r) throw new NotFoundException('工单不存在或已删除');
    const [jobRecord] = await this.db.select().from(sysParam).where(eq(sysParam.paramKey, key(id)));
    const job = jobRecord ? (JSON.parse(jobRecord.paramValue) as Job) : null;
    const isManager = roles.some((role) => ['aiservice_admin', 'delivery_manager'].includes(role));
    if (job) {
      await this.allow(job, user, roles, r);
    } else {
      // 待办任务缺失（如补齐调试准备卡片直达）时按工单本身授权：管理员、当前调试人员或本单项目负责人。
      const fallbackValues = readDeliveryFieldValues(r.deliveryFields);
      let authorized = isManager || await this.debugAssociationAccess(r, user);
      if (!authorized) {
        const [actor] = await this.db.select().from(staff)
          .where(and(staffForEmployee(user), eq(staff.status, 'active'))).limit(1);
        authorized = !!actor && actor.id === fallbackValues.projectManagerStaffId;
      }
      if (!authorized) throw new ForbiddenException('仅本任务办理人或管理人员可办理关联');
    }
    const [c] = r?.contractId
      ? await this.db
          .select({ docNo: contract.docNo, title: contract.title })
          .from(contract)
          .where(eq(contract.id, r.contractId))
      : [];
    const [project] = r?.projectId
      ? await this.db.select().from(serviceProject).where(eq(serviceProject.id, r.projectId))
      : [];
    const changePermission = r.projectId ? await this.changePermission(r, user, roles) : null;
    const canChange = !!changePermission?.permitted;
    const liveGridTask = job?.mode === 'grid-preparation' && ['pending', 'complete'].includes(job.state ?? '') &&
      !!r && !['cancelled', 'completed', 'closed'].includes(r.status);
    // 子系统关联权限始终按工单状态计算：网格准备期、待办缺失或待办完成后，项目负责人都能在本页办理子系统。
    let associationPermission = { canEdit: false, lockedReason: '' };
    if (this.subsystems && r.ticketType === 'delivery' &&
        !['cancelled', 'completed', 'closed'].includes(r.status)) {
      try {
        associationPermission = await this.subsystems.preparationPermission(id, user, isManager);
      } catch {
        associationPermission = { canEdit: false, lockedReason: '' };
      }
    }
    const values = readDeliveryFieldValues(r?.deliveryFields);
    const missingFields = r ? debugPreparationMissing(r) : [];
    const assigned = values.debugStaffId || (r?.currentNode === 'debugging' ? r.handlerStaffId : '');
    const [assignedPerson] = assigned ? await this.db.select().from(staff)
      .where(eq(staff.id, assigned)).limit(1) : [];
    const operatorRequired = !!r && r.dispatchMode !== 'none';
    const canAssociateProject = !!job && job.state === 'pending' &&
      (r?.status === 'pending_project' || (job.mode === 'grid-preparation' &&
        gridAssociationStatuses.includes(r?.status as typeof gridAssociationStatuses[number]))) &&
      ((await this.member(job, user)) ||
      isManager ||
      await this.debugAssociationAccess(r, user));
    return {
      job,
      contractNo: c?.docNo,
      contractName: c?.title,
      ticketNo: r?.ticketNo,
      revision: r?.deliveryRevision,
      projectId: r?.projectId,
      projectName: project?.name ?? null,
      projectRecordId: job?.projectRecordId ?? null,
      canChange,
      changeLockedReason: changePermission?.reason ?? '',
      gridPreparation: job?.mode === 'grid-preparation',
      gridAssociation: job?.mode === 'grid-preparation',
      gridStaffId: job?.gridStaffId ?? null,
      serviceAddress: values.serviceAddress || r?.serviceAddress || '',
      canAssociateSubsystems: associationPermission.canEdit,
      subsystemLockedReason: associationPermission.lockedReason,
      canCreateProject: liveGridTask && job?.state === 'pending' &&
        (r?.status === 'pending_project' || (job?.mode === 'grid-preparation' &&
          gridAssociationStatuses.includes(r?.status as typeof gridAssociationStatuses[number]))),
      canCreateSubsystem: associationPermission.canEdit,
      canRetry: roles.includes('aiservice_admin'),
      missingFields,
      operatorRequired,
      operatorInfo: values.operatorInfo,
      externalDebugProviderMode: isExternalDebugStaff(assignedPerson),
      canEditOperator: !!r && await this.canEditOperator(r, user,
        roles.some(role => ['aiservice_admin', 'delivery_manager'].includes(role))),
      canComplete: canAssociateProject,
    };
  }

  async changePermission(
    row: typeof ticket.$inferSelect,
    user: string,
    roles: string[],
  ): Promise<{ permitted: boolean; reason: string }> {
    const terminal = ['completed', 'closed', 'cancelled'].includes(row.status);
    if (terminal) {
      const admin = roles.includes('aiservice_admin');
      return { permitted: admin, reason: admin ? '' : '终态工单仅管理员可变更项目' };
    }
    const manager = roles.some(role => ['aiservice_admin', 'delivery_manager'].includes(role));
    if (manager) return { permitted: true, reason: '' };
    const values = readDeliveryFieldValues(row.deliveryFields);
    const [actor] = await this.db.select().from(staff)
      .where(and(staffForEmployee(user), eq(staff.status, 'active'))).limit(1);
    if (!actor) return { permitted: false, reason: '仅管理人员、本单项目负责人或当前内部调试人员可变更项目' };
    if (actor.id === values.projectManagerStaffId) return { permitted: true, reason: '' };
    if (row.ticketType !== 'delivery' || row.dispatchMode === 'none') {
      return { permitted: false, reason: '仅管理人员或本单项目负责人可变更项目' };
    }
    const assigned = values.debugStaffId || (row.currentNode === 'debugging' ? row.handlerStaffId : '');
    if (!assigned || actor.id !== assigned) {
      return { permitted: false, reason: '仅管理人员、本单项目负责人或当前内部调试人员可变更项目' };
    }
    const [assignedPerson] = await this.db.select().from(staff)
      .where(eq(staff.id, assigned)).limit(1);
    if (isExternalDebugStaff(assignedPerson)) {
      return { permitted: false, reason: '外部调试人员暂不可变更项目，请联系项目负责人代办' };
    }
    return { permitted: true, reason: '' };
  }

  async saveOperator(id: string, input: unknown, user: string, manager: boolean) {
    const parsed = operatorInfoInput.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '运营/使用方格式不正确');
    const command = parsed.data;
    const [before] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!before) throw new BadRequestException('工单不存在');
    const previousValues = readDeliveryFieldValues(before.deliveryFields);
    const assigned = previousValues.debugStaffId || (before.currentNode === 'debugging' ? before.handlerStaffId : '');
    const [assignedPerson] = assigned ? await this.db.select().from(staff)
      .where(eq(staff.id, assigned)).limit(1) : [];
    const [actor] = manager ? [] : await this.db.select().from(staff)
      .where(and(staffForEmployee(user), eq(staff.status, 'active'))).limit(1);
    const canWrite = manager || (!!actor && (
      actor.id === previousValues.projectManagerStaffId ||
      (!!assignedPerson && actor.id === assigned && !isExternalDebugStaff(assignedPerson))
    ));
    if (!canWrite)
      throw new ForbiddenException('仅项目负责人、本单内部调试人员或管理人员可填写运营/使用方');
    await this.db.transaction(async tx => {
      const [row] = await tx.select().from(ticket).where(eq(ticket.id, id)).for('update');
      if (!row || row.deliveryRevision !== command.revision || row.ticketType !== 'delivery' ||
        row.dispatchMode === 'none' || !['project', 'construction', 'debugging'].includes(row.currentNode ?? '') ||
        !operatorEditableStatuses.includes(row.status))
        throw new ConflictException('工单已更新或当前不能保存运营/使用方');
      if (await this.hasDebugExecutionRecord(id))
        throw new ConflictException('已有调试执行记录，运营/使用方仅可查看');
      const current = readDeliveryFieldValues(row.deliveryFields);
      const lockedAssigned = current.debugStaffId || row.handlerStaffId || '';
      if (lockedAssigned !== assigned)
        throw new ConflictException('调试负责人已变化，请刷新后重试');
      const values = { ...current, operatorInfo: command.operatorInfo };
      const updated = await tx.update(ticket).set({
        deliveryFields: values,
        deliveryRevision: command.revision + 1,
        updatedAt: new Date(),
        updatedBy: user,
      }).where(and(
        eq(ticket.id, id),
        eq(ticket.currentNode, row.currentNode!),
        eq(ticket.status, row.status),
        sql`COALESCE(${ticket.deliveryRevision},0)=${command.revision}`,
      )).returning({ id: ticket.id });
      if (!updated.length) throw new ConflictException('工单已被其他人修改，请刷新后重试');
      const audit = await tx.insert(ticketLog).values({
        ticketId: id,
        action: 'association_operator_info_saved',
        operator: user,
        content: buildTicketAudit('保存运营/使用方', [{
          field: '运营/使用方',
          before: previousValues.operatorInfo || '未填写',
          after: command.operatorInfo || '未填写',
        }]),
      }).returning({ id: ticketLog.id });
      if (!audit.length) throw new ConflictException('项目变更日志写入失败，请重试');
    });
    const [saved] = await this.db.select()
      .from(ticket).where(eq(ticket.id, id)).limit(1);
    if (saved && ['construction', 'debugging'].includes(saved.currentNode ?? '') &&
      !['pending_project', 'completed', 'closed', 'cancelled'].includes(saved.status) &&
      isDebugPreparationComplete(saved)) {
      await this.debugNotifications.notifyExecutionReady(id, user);
    }
    await this.syncContactParty(previousValues.parkingContactId, command.operatorInfo);
    return {
      success: true,
      ticketId: id,
      revision: command.revision + 1,
      operatorInfo: command.operatorInfo,
      missingFields: debugPreparationMissing({
        projectId: saved?.projectId,
        deliveryFields: { ...previousValues, operatorInfo: command.operatorInfo },
      }),
    };
  }

  private async syncContactParty(contactId: string | undefined, operatorInfo: string) {
    if (!this.archiveBase || !contactId || !operatorInfo.trim()) return;
    const page = await this.archiveBase.search('parties', ['主体名称', '状态', '演示数据'], {
      conjunction: 'and',
      conditions: [
        { field_name: '主体名称', operator: 'is', value: [operatorInfo.trim()] },
        { field_name: '状态', operator: 'is', value: ['有效'] },
        { field_name: '演示数据', operator: 'is', value: ['false'] },
      ],
    }, undefined, 5);
    const party = page.items?.find(row => row.record_id && row.fields['演示数据'] !== true);
    if (!party?.record_id) throw new BadRequestException('请选择有效的运营/使用方档案');
    await this.archiveBase.write('contacts', { 所属单位: [party.record_id] }, contactId);
  }

  /** 整单查看：办理人（目标群成员/私聊收件人）与管理员可在关联页查看工单全量字段。 */
  async ticketView(id: string, user: string, roles: string[]) {
    const job = await this.job(id);
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    await this.allow(job, user, roles, row);
    if (!row) throw new BadRequestException('工单不存在');
    const document = await this.deliveryFields.get(id);
    const values = document.values;
    const [c] = row.contractId
      ? await this.db
          .select({ docNo: contract.docNo, title: contract.title })
          .from(contract)
          .where(eq(contract.id, row.contractId))
      : [];
    const source = document.source;
    return {
      readonlyDetails: document.readonlyDetails,
      document: {
        ...document,
        source: { ...source, erpSource: undefined },
        values: { ...values, manualSource: undefined, constructionDraft: undefined, acceptanceFiles: [] },
        surveyAttachments: [],
      },
      createdAt: row.createdAt.toISOString(),
      ticketNo: row.ticketNo,
      title: row.title,
      status: row.status,
      statusLabel: getTicketStatusLabel(row.status, 'delivery', row.currentNode as DeliveryNode | null),
      currentNode: row.currentNode ?? '',
      contractNo: c?.docNo ?? '',
      contractName: c?.title ?? '',
      salesName: document.salesDisplayName || source.salesName || '',
      serviceLevel: values.serviceLevel || source.serviceLevel,
      constructionText: document.needConstruction == null ? '' : document.needConstruction ? '需施工' : '无需施工',
      debugText: debugModeLabel(document.debugMode),
      acceptanceText: source?.acceptanceRequirement
        ? ACCEPTANCE_REQUIREMENT_LABELS[source.acceptanceRequirement]
        : '',
      orderNo: values.orderNo,
      serviceAddress: (values.serviceAddress || row.serviceAddress) ?? '',
      parkingContactId: values.parkingContactId,
      parkingContact: values.parkingContact,
      parkingContactPhone: values.parkingContactPhone,
      operatorInfo: values.operatorInfo,
      operatorPhone: values.operatorPhone,
      plannedConstructionStart: values.plannedConstructionStart,
      plannedConstructionEnd: values.plannedConstructionEnd,
      projectManager: document.projectManagerName || '',
    };
  }
  async projects(id: string, user: string, roles: string[], keyword: string, cursor?: string) {
    const context = await this.get(id, user, roles);
    if (keyword.length > 200) throw new BadRequestException('搜索内容过长');
    const scopeReferences = await this.scopeGridReferences(id, user, roles);
    if (context.gridPreparation || scopeReferences === null || scopeReferences.length > 0) {
      const isAdmin = roles.includes('aiservice_admin');
      if (isAdmin) {
        if (cursor && !/^all:\d+$/.test(cursor)) throw new BadRequestException('项目分页参数无效，请重新查询');
        const loadAll = async () => {
          const all: BaseRow[] = [];
          let next: string | undefined;
          const seen = new Set<string>();
          do {
            const page = await this.base.search('projects', ['项目名称', '详细地址', '所属服务网格', '演示数据'],
              { conjunction: 'and', conditions: [{ field_name: '演示数据', operator: 'is', value: ['false'] }] },
              next, 500);
            all.push(...(page.items ?? []).filter(project => project.fields['演示数据'] !== true));
            if (!page.has_more) break;
            if (!page.page_token || seen.has(page.page_token) || all.length >= 5000 || seen.size >= 10)
              break;
            seen.add(page.page_token);
            next = page.page_token;
          } while (next);
          return all.map(project => ({ id: project.record_id!, name: text(project.fields['项目名称']),
            address: text(project.fields['详细地址']) }));
        };
        const mapped = await this.projectListCache.get('all', loadAll);
        const serviceAddress = normalizeAddress(context.serviceAddress ?? '');
        const suggestions = serviceAddress
          ? mapped.filter(project => addressMatches(serviceAddress, normalizeAddress(project.address)))
          : [];
        const filtered = mapped.filter(project => project.name.toLowerCase().includes(keyword.trim().toLowerCase()));
        const offset = cursor ? Number(cursor.slice(4)) : 0;
        return {
          items: filtered.slice(offset, offset + 30),
          next: offset + 30 < filtered.length ? 'all:' + (offset + 30) : null,
          suggestions,
          suggestedProjectId: suggestions.length === 1 ? suggestions[0].id : null,
          uniqueMatch: suggestions.length === 1 ? suggestions[0] : null,
        };
      }
      const references = scopeReferences ?? [];
      if (cursor && !/^grid:\d+$/.test(cursor)) throw new BadRequestException('项目分页参数无效，请重新查询');
      const loadGrid = async () => {
        const all: BaseRow[] = [];
        let next: string | undefined;
        const seen = new Set<string>();
        if (references.length) {
          do {
            const page = await this.base.search('projects',
              ['项目名称', '详细地址', '所属服务网格', '演示数据'],
              { conjunction: 'and',
                conditions: [{ field_name: '演示数据', operator: 'is', value: ['false'] }],
                children: [{ conjunction: 'or', conditions: references.map(reference => ({
                  field_name: '所属服务网格', operator: 'contains' as const, value: [reference],
                })) }],
              }, next, 500);
            all.push(...(page.items ?? []).filter(project => {
              const links = ids(project.fields['所属服务网格']);
              return project.fields['演示数据'] !== true && links.length === 1 && references.includes(links[0]);
            }));
            if (!page.has_more) break;
            if (!page.page_token || seen.has(page.page_token) || all.length >= 5000 || seen.size >= 10)
              break;
            seen.add(page.page_token);
            next = page.page_token;
          } while (next);
        }
        return all.map(project => ({ id: project.record_id!, name: text(project.fields['项目名称']),
          address: text(project.fields['详细地址']) }));
      };
      const mapped = await this.projectListCache.get('grid:' + [...references].sort().join(','), loadGrid);
      const serviceAddress = normalizeAddress(context.serviceAddress ?? '');
      const suggestions = serviceAddress
        ? mapped.filter(project => addressMatches(serviceAddress, normalizeAddress(project.address)))
        : [];
      const filtered = mapped.filter(project => project.name.toLowerCase().includes(keyword.trim().toLowerCase()));
      const offset = cursor ? Number(cursor.slice(5)) : 0;
      return { items: filtered.slice(offset, offset + 30), next: offset + 30 < filtered.length ? 'grid:' + (offset + 30) : null,
        suggestions, suggestedProjectId: suggestions.length === 1 ? suggestions[0].id : null,
        uniqueMatch: suggestions.length === 1 ? suggestions[0] : null };
    }
    const page = await this.base.search(
      'projects',
      ['项目名称', '详细地址'],
      keyword
        ? {
            conjunction: 'and',
            conditions: [{ field_name: '项目名称', operator: 'contains', value: [keyword] }],
          }
        : undefined,
      cursor,
      30,
    );
    const items = (page.items ?? []).map((r) => ({
      id: r.record_id,
      name: text(r.fields['项目名称']),
      address: text(r.fields['详细地址']),
    }));
    const serviceAddress = normalizeAddress(context.serviceAddress ?? '');
    const suggestions = serviceAddress
      ? items.filter(project => addressMatches(serviceAddress, normalizeAddress(project.address)))
      : [];
    return {
      items,
      next: page.has_more ? page.page_token : null,
      suggestions,
      suggestedProjectId: suggestions.length === 1 ? suggestions[0].id : null,
      uniqueMatch: suggestions.length === 1 ? suggestions[0] : null,
    };
  }
  async notify(id: string, operator: string) {
    const current = await this.job(id);
    const job = current.state === 'voided' ? current : await this.voidIfDoomed(id, current, operator);
    if (job.state === 'voided') return job;
    const originalValue = JSON.stringify(job);
    let original = originalValue;
    if (job.target === 'group' && !job.chatId) {
      const c = await this.config();
      job.chatId = c.chatId;
      job.name = c.name;
    }
    if (
      job.state === 'complete' ||
      job.card === 'sent' ||
      (job.card === 'sending' && job.nextAttemptAt && Date.parse(job.nextAttemptAt) > Date.now())
    )
      return job;
    const leased = {
      ...job,
      card: 'sending',
      nextAttemptAt: new Date(Date.now() + 120000).toISOString(),
    };
    const claimed = await this.db
      .update(sysParam)
      .set({ paramValue: JSON.stringify(leased), updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, key(id)), eq(sysParam.paramValue, original)))
      .returning({ id: sysParam.id });
    if (!claimed.length) return this.job(id);
    original = JSON.stringify(leased);
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!row || (row.status !== 'pending_project' && job.mode !== 'grid-preparation'))
      throw new BadRequestException('当前没有待关联项目任务');
    try {
      let gridReceiver: string | undefined;
      if (job.mode === 'grid-preparation' || job.gridStaffId) {
        // 收件人优先取待办锁定的办理人（转派后指向新调试人员）；旧待办无办理人时退回服务地址网格员。
        let staffId = job.gridStaffId;
        if (!staffId) {
          const manager = await this.resolveDebuggingGrid(row, operator);
          staffId = manager.staffId;
          job.gridId = manager.gridId ?? undefined;
        }
        const [person] = await this.db.select().from(staff).where(eq(staff.id, staffId));
        if (person?.status !== 'active' || !person.platformUserId)
          throw new BadRequestException('本单调试人员尚未绑定可接收飞书通知的账号');
        const [receiver] = await this.auth.getBatchLarkUserIds([person.platformUserId]);
        if (!receiver) throw new BadRequestException('本单调试人员尚未绑定可接收飞书通知的账号');
        Object.assign(job, { gridStaffId: staffId,
          userId: person.platformUserId, name: person.name });
        gridReceiver = receiver;
      }
      if (job.target === 'group' && !job.chatId)
        throw new BadRequestException('请先配置机器人接收群');
      const data = await this.bot.associationCard(
        gridReceiver || (job.target === 'group' ? job.chatId || '' : job.email || ''),
        {
          config: { wide_screen_mode: true },
          header: {
            template: 'blue',
            title: { tag: 'plain_text', content: job.mode === 'grid-preparation'
              ? '交付工单：请关联项目和子系统' : '交付工单：请关联合同和项目' },
          },
          elements: [
            {
              tag: 'div',
              text: {
                tag: 'plain_text',
                content:
                  '工单号：' +
                  row.ticketNo +
                  '\n' +
                  row.title +
                  (job.mode === 'grid-preparation'
                    ? '\n服务地址：' + (readDeliveryFieldValues(row.deliveryFields).serviceAddress || row.serviceAddress || '') +
                      '\n请关联本单服务地址网格内的项目，核对子系统的车位数和通道数。停车收费系统填车位数和通道数，车位引导/路边停车仅填车位数，人行门禁无需填写，无需等待施工派单。'
                    : '\n请从项目档案选择项目，提交后自动回填工单并启动适用节点。'),
              },
            },
            {
              tag: 'action',
              actions: [
                {
                  tag: 'button',
                  type: 'primary',
                  text: { tag: 'plain_text', content: job.mode === 'grid-preparation' ? '关联项目和子系统' : '关联项目' },
                  url: baseUrl + '/delivery/associate/' + id,
                },
              ],
            },
          ],
        },
        'assoc-' + id + (job.addressSeq ? ':' + job.addressSeq : ''),
        gridReceiver ? 'user_id' : job.target === 'group' ? 'chat_id' : 'email',
      );
      job.card = 'sent';
      job.messageId = String(data.message_id ?? '');
    } catch (error) {
      job.attempts = (job.attempts ?? 0) + 1;
      job.nextAttemptAt = new Date(
        Date.now() + Math.min(600000, 30000 * 2 ** job.attempts),
      ).toISOString();
      job.card = 'failed';
      job.cardError = error instanceof Error ? error.message : '飞书消息发送失败';
    }
    await this.db
      .update(sysParam)
      .set({ paramValue: JSON.stringify(job), updatedBy: operator, updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, key(id)), eq(sysParam.paramValue, original)));
    if (job.card === 'sent') {
      const current = await this.job(id);
      if (current.state === 'complete' && !current.messageId) {
        await this.db
          .update(sysParam)
          .set({
            paramValue: JSON.stringify({ ...current, messageId: job.messageId, card: 'sent' }),
          })
          .where(
            and(eq(sysParam.paramKey, key(id)), eq(sysParam.paramValue, JSON.stringify(current))),
          );
        await this.refreshCard(id);
      }
    }
    await this.db.insert(ticketLog).values({
      ticketId: id,
      action: 'project_association_card',
      content:
        job.card === 'sent'
          ? '已推送项目关联飞书卡片到' + job.name
          : '项目关联卡片发送失败，请检查飞书消息权限后重试',
      operator,
    });
    return job;
  }
  async complete(id: string, input: unknown, user: string, roles: string[] = []) {
    const p = z
      .object({
        projectRecordId: z.string().regex(/^rec[a-zA-Z0-9]+$/),
        revision: z.number().int().nonnegative(),
        operatorInfo: z.string().trim().max(2000, '运营/使用方最多2000字').optional(),
        subsystemIds: z.array(z.string().regex(/^base:rec[a-zA-Z0-9]+$/, '请选择正式子系统'))
          .max(1, '只能选择一个关联子系统').optional(),
        counts: z.array(z.object({
          subsystemId: z.string().regex(/^base:rec[a-zA-Z0-9]+$/, '请选择正式子系统'),
          channelCount: channelCountSchema.optional().default(null),
          parkingSpaceCount: parkingSpaceCountSchema.optional().default(null),
        }).strict()).max(1, '只能选择一个关联子系统').optional(),
      })
      .strict()
      .superRefine((value, context) => {
        if (!value.counts) return;
        if (value.counts.length !== (value.subsystemIds?.length ?? 0) ||
            value.counts.some(item => !value.subsystemIds?.includes(item.subsystemId)))
          context.addIssue({ code: 'custom', path: ['counts'], message: '请核对所选子系统的车位数和通道数' });
      })
      .safeParse(input);
    if (!p.success) throw new BadRequestException('请选择项目档案中的项目');
    const job = await this.voidIfDoomed(id, await this.job(id), user);
    if (job.state === 'voided') throw new ConflictException(job.voidReason ?? '关联任务已作废');
    const [permissionRow] = await this.db.select().from(ticket).where(eq(ticket.id, id)).limit(1);
    const permitted = await this.member(job, user) ||
      roles.some(role => ['aiservice_admin', 'delivery_manager'].includes(role)) ||
      await this.debugAssociationAccess(permissionRow, user);
    if (!permitted)
      throw new ForbiddenException('仅本任务办理人可关联项目');
    if (job.state === 'complete') {
      if (job.projectRecordId !== p.data.projectRecordId)
        throw new ConflictException('该任务已关联其他项目');
      await this.refreshCard(id);
      await this.debugNotifications.deliver(id);
      return { success: true };
    }
    const [project] = await this.base.batchGet('projects', [p.data.projectRecordId]);
    if (!project || !text(project.fields['项目名称']))
      throw new BadRequestException('项目档案不存在，请重新选择');
    if (job.mode === 'grid-preparation') {
      await this.assertGridProject(id, user, roles, project);
    } else {
      const references = await this.scopeGridReferences(id, user, roles);
      const projectGrids = ids(project.fields['所属服务网格']);
      if (references !== null && references.length > 0 &&
        (project.fields['演示数据'] === true || projectGrids.length !== 1 || !references.includes(projectGrids[0])))
        throw new ForbiddenException('只能关联本人负责网格内的正式项目');
    }
    const hash = createHash('sha256')
        .update('delivery:projects:' + p.data.projectRecordId)
        .digest('hex'),
      projectId =
        hash.slice(0, 8) +
        '-' +
        hash.slice(8, 12) +
        '-4' +
        hash.slice(13, 16) +
        '-8' +
        hash.slice(17, 20) +
        '-' +
        hash.slice(20, 32);
    const f = project.fields;
    const [pending] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    const canCompleteCurrentNode = job.mode === 'grid-preparation'
      ? gridAssociationStatuses.includes(pending?.status as typeof gridAssociationStatuses[number])
      : pending?.status === 'pending_project';
    if (!pending || !canCompleteCurrentNode || pending.deliveryRevision !== p.data.revision)
      throw new ConflictException('工单已更新，请刷新');
    const needsDirectDebugging = !pending.needConstruction && pending.dispatchMode !== 'none';
    const operatorRequired = pending.dispatchMode !== 'none';
    const pendingValues = readDeliveryFieldValues(pending.deliveryFields);
    const submittedOperator = p.data.operatorInfo?.trim() ?? '';
    const effectiveOperator = submittedOperator || (pendingValues.operatorInfo ?? '').trim();
    if (operatorRequired && !effectiveOperator)
      throw new BadRequestException('请填写运营/使用方');
    const selectedSubsystems = p.data.subsystemIds;
    const selectedSubsystemCounts = selectedSubsystems?.length
      ? await this.subsystems?.validateProjectRecordSelection(
          selectedSubsystems, p.data.projectRecordId, projectId,
          text(f['详细地址']) || null,
          p.data.counts?.map(item => ({
            subsystemId: item.subsystemId,
            channelCount: item.channelCount ?? null,
            parkingSpaceCount: item.parkingSpaceCount ?? null,
          })),
        ) ?? []
      : [];
    const selectedSubsystemNames = selectedSubsystems !== undefined
      ? (await this.subsystems?.describeNames(selectedSubsystems,
          { id: projectId, address: text(f['详细地址']) || null },
          p.data.projectRecordId) ?? selectedSubsystems)
      : [];
    const debugGrid = needsDirectDebugging ? await this.resolveDebuggingGrid(pending, user) : null;
    const acceptancePlan = !pending.needConstruction && pending.dispatchMode === 'none'
      ? await this.acceptance.plan(id)
      : null;
    await this.db.transaction(async (tx) => {
      const [r] = await tx.select().from(ticket).where(eq(ticket.id, id)).for('update');
      const canCompleteCurrentNode = job.mode === 'grid-preparation'
        ? gridAssociationStatuses.includes(r?.status as typeof gridAssociationStatuses[number])
        : r?.status === 'pending_project';
      if (!r || !canCompleteCurrentNode || r.deliveryRevision !== p.data.revision)
        throw new ConflictException('工单已更新，请刷新');
      const [c] = await tx.select().from(contract).where(eq(contract.id, r.contractId!));
      if (!c) throw new BadRequestException('销售合同不存在');
      const values = readDeliveryFieldValues(r.deliveryFields),
        source = values.manualSource ?? readContractDeliverySource(c.deliverySource),
        node = r.needConstruction
          ? 'construction'
          : r.dispatchMode !== 'none'
            ? 'debugging'
            : 'acceptance',
        skipped =
          node === 'acceptance' &&
          ['none', 'offline_ours'].includes(source.acceptanceRequirement ?? '');
      const status = skipped
        ? 'completed'
        : node === 'construction'
          ? 'pending_dispatch'
          : node === 'debugging'
            ? 'pending_subsystem'
            : 'pending_acceptance';
      await tx
        .insert(serviceProject)
        .values({
          id: projectId,
          projectNo: 'BASE-' + p.data.projectRecordId,
          name: text(f['项目名称']),
          address: text(f['详细地址']),
          province: text(f['省']),
          city: text(f['市']),
          district: text(f['区／县']),
          source: 'target_base:' + p.data.projectRecordId,
          status: 'active',
        })
        .onConflictDoUpdate({
          target: serviceProject.id,
          set: { name: text(f['项目名称']), address: text(f['详细地址']), updatedAt: new Date() },
        });
      // 需施工工单建单即进入施工派单：补关联时只回填项目与字段，不重置节点状态、施工服务商与施工进度。
      const alreadyInNode = r.currentNode === node && r.status !== 'pending_project';
      const nextFields = readDeliveryFieldValues({
        ...values,
        ...(r.deliveryFields as Record<string, unknown> | null),
        ...(debugGrid ? {
          projectManagerStaffId: debugGrid.staffId,
        } : {}),
        ...(debugGrid && !values.debugStaffId ? { debugStaffId: debugGrid.staffId } : {}),
        ...(selectedSubsystems !== undefined ? {
          subsystemIds: selectedSubsystems,
          subsystemCounts: selectedSubsystemCounts,
        } : {}),
        operatorInfo: operatorRequired ? (submittedOperator || (values.operatorInfo ?? '').trim()) : '',
      });
      const completeStaffIds = [...new Set([
        values.projectManagerStaffId, nextFields.projectManagerStaffId,
        values.debugStaffId, nextFields.debugStaffId,
      ].filter(Boolean))];
      const completeStaffNames: Record<string, string> = completeStaffIds.length
        ? Object.fromEntries((await tx.select({ id: staff.id, name: staff.name }).from(staff)
            .where(inArray(staff.id, completeStaffIds)))
            .map((person: { id: string; name: string }) => [person.id, person.name]))
        : {};
      const completeTransition = buildTransitionChanges(
        { status: r.status, currentNode: r.currentNode },
        {
          status: alreadyInNode ? r.status : status,
          currentNode: alreadyInNode ? r.currentNode : node,
        },
        'delivery',
      );
      const completeChanges: TicketAuditChange[] = [
        { field: '项目名称', before: '未关联', after: text(f['项目名称']) },
        ...buildDeliveryFieldChanges(values, nextFields, completeStaffNames),
        ...(selectedSubsystems !== undefined ? [{
          field: '关联子系统',
          before: '未关联',
          after: selectedSubsystemNames.length ? selectedSubsystemNames.join('、') : '未关联',
        }] : []),
        ...completeTransition,
      ];
      await tx
        .update(ticket)
        .set({
          projectId,
          title: text(f['项目名称']) + ' 交付服务',
          ...(alreadyInNode ? {} : {
            currentNode: node,
            status,
            // 转派后调试人员已变更时保留新调试人员作为执行人，不再被地址网格员覆盖。
            handlerStaffId: (values.debugStaffId || debugGrid?.staffId) ?? acceptancePlan?.staffId ?? null,
            ...(skipped ? { closedAt: new Date() } : {}),
          }),
          deliveryFields: nextFields,
          ...(debugGrid ? {
            gridId: debugGrid.gridId,
          } : {}),
          deliveryRevision: p.data.revision + 1,
          updatedBy: user,
          updatedAt: new Date(),
        })
        .where(eq(ticket.id, id));
      await tx
        .update(contract)
        .set({ projectId, updatedAt: new Date(), updatedBy: user })
        .where(eq(contract.id, c.id));
      const [fresh] = await tx
        .select()
        .from(sysParam)
        .where(eq(sysParam.paramKey, key(id)))
        .for('update');
      const latest = JSON.parse(fresh.paramValue) as Job;
      if (job.mode === 'grid-preparation') {
        if (latest.mode !== job.mode || latest.gridStaffId !== job.gridStaffId || latest.state !== 'pending')
          throw new ConflictException('网格关联待办已变化，请刷新后重试');
        if (!roles.some(role => ['aiservice_admin', 'delivery_manager'].includes(role)) &&
          !await this.member(latest, user))
          throw new ForbiddenException('本网格办理人身份已变化，无法保存');
      }
      const completed: Job = {
        ...latest,
        state: 'complete',
        projectRecordId: p.data.projectRecordId,
        completedBy: user,
        completedAt: new Date().toISOString(),
      };
      await tx
        .update(sysParam)
        .set({ paramValue: JSON.stringify(completed), updatedBy: user, updatedAt: new Date() })
        .where(eq(sysParam.paramKey, key(id)));
      if (node === 'acceptance' && acceptancePlan) await this.acceptance.enqueue(tx, id, acceptancePlan, user);
      await tx.insert(ticketLog).values({
        ticketId: id,
        action: 'project_association_completed',
        content: buildTicketAudit(
          '办理人员完成合同与项目关联，已回填项目和运营/使用方：' + text(f['项目名称']),
          completeChanges,
        ),
        operator: user,
      });
      await this.managerNotifications.progress(tx, { ...r, projectId, currentNode: node, status }, 'parallel-route-started',
        r.needConstruction && r.dispatchMode !== 'none'
          ? '项目已关联，施工派单与调试路线并行启动；待施工派单回填后分配调试负责人。'
          : '项目已关联，适用路线已启动。', user);
    });
    if (selectedSubsystems === undefined)
      await this.subsystems?.autoAssociateProjectSubsystems(id, user);
    if (operatorRequired && effectiveOperator)
      await this.syncContactParty(pendingValues.parkingContactId, effectiveOperator);
    await this.debugNotifications.deliver(id);
    await this.managerNotifications.deliver(id);
    if (acceptancePlan) await this.acceptance.notify(id);
    await this.refreshCard(id);
    try {
      await this.providers.queue(id, user);
    } catch {
      /* Persisted association permits background recovery. */
    }
    try {
      await this.debugNotifications.notifyExecutionReady(id, user);
    } catch {
      /* 通知留在 outbox，由重试机制补偿 */
    }
    return { success: true, projectId, revision: p.data.revision + 1 };
  }

  async change(id: string, input: unknown, user: string, roles: string[] = []) {
    const body = projectChangeSchema.safeParse(input);
    if (!body.success) throw new BadRequestException(body.error.issues[0]?.message ?? '变更参数不正确');
    const reason = body.data.reason ?? '';
    const [before] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!before) throw new NotFoundException('工单不存在或已删除');
    if (!before.projectId) throw new BadRequestException('本工单尚未关联项目，请先完成首次关联');
    if ((before.deliveryRevision ?? 0) !== body.data.revision) throw new ConflictException('工单已更新，请刷新');
    const permission = await this.changePermission(before, user, roles);
    if (!permission.permitted) throw new ForbiddenException(permission.reason || '无项目变更权限');
    const beforeValues = readDeliveryFieldValues(before.deliveryFields);
    const operatorChanged = body.data.operatorInfo !== undefined &&
      body.data.operatorInfo.trim() !== beforeValues.operatorInfo;
    if (operatorChanged && !await this.canEditOperator(before, user,
      roles.some(role => ['aiservice_admin', 'delivery_manager'].includes(role))))
      throw new ForbiddenException('无权修改运营/使用方');
    const [project] = await this.base.batchGet('projects', [body.data.projectRecordId]);
    const projectName = text(project?.fields['项目名称']);
    if (!project || !projectName) throw new BadRequestException('项目档案不存在，请重新选择');
    const scopeReferences = await this.scopeGridReferences(id, user, roles);
    const projectGrids = ids(project.fields['所属服务网格']);
    if (scopeReferences !== null && scopeReferences.length > 0 &&
      (project.fields['演示数据'] === true || projectGrids.length !== 1 || !scopeReferences.includes(projectGrids[0])))
      throw new ForbiddenException('只能关联本人负责网格内的正式项目');
    const [currentProject] = await this.db.select().from(serviceProject)
      .where(eq(serviceProject.id, before.projectId));
    if (currentProject?.source === 'target_base:' + body.data.projectRecordId) {
      throw new BadRequestException('新项目不能与当前项目相同');
    }
    const hash = createHash('sha256').update('delivery:projects:' + body.data.projectRecordId).digest('hex');
    const projectId = hash.slice(0, 8) + '-' + hash.slice(8, 12) + '-4' + hash.slice(13, 16) +
      '-8' + hash.slice(17, 20) + '-' + hash.slice(20, 32);
    const selectedSubsystems = body.data.subsystemIds;
    let selectedCounts: Array<{ subsystemId: string; channelCount: number | null; carparkCount: number | null; parkingSpaceCount: number | null }> = [];
    if (selectedSubsystems?.length) {
      selectedCounts = await this.subsystems?.validateProjectRecordSelection(
        selectedSubsystems, body.data.projectRecordId, projectId,
        text(project.fields['详细地址']) || null,
        body.data.counts?.map(item => ({
          subsystemId: item.subsystemId,
          channelCount: item.channelCount ?? null,
          parkingSpaceCount: item.parkingSpaceCount ?? null,
        })),
      ) ?? [];
    }
    const beforeChangeValues = readDeliveryFieldValues(before.deliveryFields);
    const beforeSubsystemNames = selectedSubsystems !== undefined
      ? (await this.subsystems?.describeNames(beforeChangeValues.subsystemIds,
          currentProject ? { id: currentProject.id, address: currentProject.address } : null) ?? beforeChangeValues.subsystemIds)
      : [];
    const afterSubsystemNames = selectedSubsystems !== undefined
      ? (await this.subsystems?.describeNames(selectedSubsystems,
          { id: projectId, address: text(project.fields['详细地址']) || null },
          body.data.projectRecordId) ?? selectedSubsystems)
      : [];
    let changeSequence = 0;
    let oldAssociationStaffId: string | undefined;
    let result: { success: boolean; projectId: string; revision: number } | null = null;
    await this.db.transaction(async tx => {
      const [row] = await tx.select().from(ticket).where(eq(ticket.id, id)).for('update');
      if (!row || !row.projectId || (row.deliveryRevision ?? 0) !== body.data.revision) {
        throw new ConflictException('工单已更新，请刷新');
      }
      const locked = await this.changePermission(row, user, roles);
      if (!locked.permitted) throw new ForbiddenException(locked.reason || '无项目变更权限');
      if (row.projectId === projectId) throw new BadRequestException('新项目不能与当前项目相同');
      const values = readDeliveryFieldValues(row.deliveryFields);
      const addressInfo = projectAddressInfo(project);
      const serviceAddress = addressInfo.address || values.serviceAddress;
      const coordinates = addressInfo.longitude !== null && addressInfo.latitude !== null
        ? { longitude: addressInfo.longitude, latitude: addressInfo.latitude } : {};
      const nextValues = {
        ...values,
        ...(body.data.operatorInfo !== undefined ? { operatorInfo: body.data.operatorInfo } : {}),
        province: text(project.fields['省']) || values.province,
        city: text(project.fields['市']) || values.city,
        district: text(project.fields['区／县']) || values.district,
        serviceAddress,
        ...coordinates,
        subsystemIds: selectedSubsystems ?? [],
        subsystemCounts: selectedCounts,
      };
      const changeAudit: TicketAuditChange[] = [
        { field: '项目名称', before: currentProject?.name ?? '未关联', after: projectName },
        ...buildDeliveryFieldChanges(values, nextValues).filter(change => change.field !== '关联子系统'),
      ];
      if (selectedSubsystems !== undefined &&
        JSON.stringify(beforeChangeValues.subsystemIds) !== JSON.stringify(selectedSubsystems))
        changeAudit.push({
          field: '关联子系统',
          before: beforeSubsystemNames.length ? beforeSubsystemNames.join('、') : '未关联',
          after: afterSubsystemNames.length ? afterSubsystemNames.join('、') : '未关联',
        });
      await tx.insert(serviceProject).values({
        id: projectId,
        projectNo: 'BASE-' + body.data.projectRecordId,
        name: projectName,
        address: text(project.fields['详细地址']),
        province: text(project.fields['省']),
        city: text(project.fields['市']),
        district: text(project.fields['区／县']),
        source: 'target_base:' + body.data.projectRecordId,
        status: 'active',
      }).onConflictDoUpdate({
        target: serviceProject.id,
        set: { name: projectName, address: text(project.fields['详细地址']), updatedAt: new Date() },
      });
      await tx.update(ticket).set({
        projectId,
        title: projectName + ' 交付服务',
        province: text(project.fields['省']) || row.province,
        city: text(project.fields['市']) || row.city,
        district: text(project.fields['区／县']) || row.district,
        serviceAddress,
        deliveryFields: nextValues,
        deliveryRevision: body.data.revision + 1,
        updatedBy: user,
        updatedAt: new Date(),
      }).where(and(eq(ticket.id, id), eq(ticket.projectId, row.projectId), sql`COALESCE(${ticket.deliveryRevision}, 0) = ${body.data.revision}`));
      const changedTickets = await tx.select({ id: ticket.id }).from(ticket)
        .where(and(eq(ticket.id, id), eq(ticket.projectId, projectId)));
      if (!changedTickets.length) throw new ConflictException('工单已更新，请刷新');
      const [jobRecord] = await tx.select().from(sysParam)
        .where(eq(sysParam.paramKey, key(id))).for('update');
      if (jobRecord) {
        const latest = JSON.parse(jobRecord.paramValue) as Job;
        if (latest.state !== 'complete') throw new ConflictException('关联待办状态已变化，请刷新后重试');
        oldAssociationStaffId = latest.gridStaffId;
        changeSequence = (latest.changeSequence ?? 0) + 1;
        const changed: Job = {
          ...latest,
          projectRecordId: body.data.projectRecordId,
          changeSequence: (latest.changeSequence ?? 0) + 1,
          changeReason: reason || undefined,
        };
        await tx.update(sysParam).set({
          paramValue: JSON.stringify(changed), updatedBy: user, updatedAt: new Date(),
        }).where(eq(sysParam.paramKey, key(id)));
      }
      await tx.insert(ticketLog).values({
        ticketId: id,
        action: 'project_association_changed',
        operator: user,
        content: JSON.stringify({
          from: currentProject?.name ?? row.projectId,
          to: projectName,
          fromRecordId: currentProject?.source?.slice('target_base:'.length) ?? null,
          toRecordId: body.data.projectRecordId,
          reason,
          revision: body.data.revision + 1,
          summary: '项目由 ' + (currentProject?.name ?? '未关联') + ' 变更为 ' + projectName +
            (reason ? '（原因：' + reason + '）' : ''),
          changes: changeAudit,
        }),
      });
      result = { success: true, projectId, revision: body.data.revision + 1 };
    });
    if (selectedSubsystems === undefined) await this.subsystems?.autoAssociateProjectSubsystems(id, user);
    if (operatorChanged && body.data.operatorInfo)
      await this.syncContactParty(beforeValues.parkingContactId, body.data.operatorInfo);
    await this.readiness?.reconcileTicket(id);
    await this.debugNotifications.notifyProjectChanged(id, user, {
      changeSequence,
      changeReason: reason || undefined,
      oldProjectName: currentProject?.name ?? '',
      newProjectName: projectName,
      oldStaffId: oldAssociationStaffId,
    });
    await this.acceptance.reassignUnsubmitted?.(id, user);
    return result;
  }

  /** 调试转派时若工单还未关联项目且待办仍由原办理人持有，把关联项目待办改派给新调试人员，
   *  并递增地址序号使重发的卡片成为新消息；返回旧卡片消息ID用于作废。 */
  async prepareTransferReassignment(
    tx: PostgresJsDatabase,
    row: typeof ticket.$inferSelect,
    person: typeof staff.$inferSelect,
  ): Promise<{ reassigned: boolean; oldMessageId?: string }> {
    // 无需调试工单不存在转派链路，且关联项目本就由项目负责人负责，不参与改派。
    if (row.projectId || row.dispatchMode === 'none' || !person.platformUserId) return { reassigned: false };
    const [record] = await tx.select().from(sysParam).where(eq(sysParam.paramKey, key(row.id))).for('update');
    if (!record) return { reassigned: false };
    const job = JSON.parse(record.paramValue) as Job;
    if (job.state !== 'pending' || job.target === 'group' || job.gridStaffId === person.id)
      return { reassigned: false };
    const next: Job = {
      ...job,
      gridStaffId: person.id,
      userId: person.platformUserId,
      name: person.name,
      card: 'pending',
      attempts: 0,
      addressSeq: (job.addressSeq ?? 0) + 1,
    };
    delete next.nextAttemptAt;
    delete next.cardError;
    const claimed = await tx.update(sysParam)
      .set({ paramValue: JSON.stringify(next), updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, key(row.id)), eq(sysParam.paramValue, record.paramValue)))
      .returning({ id: sysParam.id });
    if (!claimed.length) return { reassigned: false };
    return { reassigned: true, oldMessageId: job.messageId };
  }

  private async resolveDebuggingGrid(row: typeof ticket.$inferSelect, user: string) {
    const values = readDeliveryFieldValues(row.deliveryFields);
    try {
      const manager = await this.deliveryFields.resolveManager(
        values.province || row.province || '',
        values.city || row.city || '',
        values.district || row.district || '',
        values.town,
      );
      if (!manager.staffId || !manager.gridId)
        throw new BadRequestException('服务地址未匹配到网格员，请检查服务地址及服务网格');
      const [person] = await this.db.select().from(staff).where(eq(staff.id, manager.staffId));
      if (person?.status !== 'active')
        throw new BadRequestException('匹配到的网格员未启用，请检查服务网格');
      if (!person.platformUserId)
        throw new BadRequestException('匹配到的网格员未绑定飞书账号，请先绑定账号');
      return { staffId: manager.staffId, gridId: manager.gridId };
    } catch (error) {
      if (!(error instanceof BadRequestException)) throw error;
      const reason = error.message + '。处理后请重新提交项目关联。';
      await this.db.insert(ticketLog).values({
        ticketId: row.id,
        action: 'debugging_grid_assignment_blocked',
        content: reason,
        operator: user,
      });
      throw new BadRequestException(reason);
    }
  }
  async refreshCard(id: string) {
    const job = await this.job(id);
    if (job.state !== 'complete' || !job.messageId || job.completionCard === 'sent') return;
    try {
      await this.bot.updateCard(job.messageId, {
        header: {
          template: 'green',
          title: { tag: 'plain_text', content: job.mode === 'grid-preparation'
            ? '交付工单：项目已关联，可继续准备子系统' : '交付工单：项目已关联' },
        },
        elements: [
          {
            tag: 'div',
            text: {
              tag: 'plain_text',
              content: (job.mode === 'grid-preparation' ? '项目已回填原工单，请核对关联子系统的车位数和通道数（停车收费系统填车位数和通道数，车位引导/路边停车仅填车位数，人行门禁无需填写）。办理时间：'
                : '项目已回填原工单，适用节点已启动。办理时间：') + job.completedAt,
            },
          },
          {
            tag: 'action',
            actions: [
              {
                tag: 'button',
                text: { tag: 'plain_text', content: '查看工单' },
                url: baseUrl + '/delivery/associate/' + id,
              },
            ],
          },
        ],
      });
      job.completionCard = 'sent';
    } catch {
      job.completionCard = 'failed';
    }
    await this.db
      .update(sysParam)
      .set({ paramValue: JSON.stringify(job), updatedAt: new Date() })
      .where(eq(sysParam.paramKey, key(id)));
  }
}
