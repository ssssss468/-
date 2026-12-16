import { ProviderAssignmentService } from './provider-assignment.service';
import { DebugTaskNotificationService } from './debug-task-notification.service';
import { AcceptanceExecutionService } from './legacy/modules/ticket/acceptance-execution.service';
import { DeliveryFieldsService } from './legacy/modules/ticket/delivery-fields.service';
import {
  associationGroupConfigSchema,
  type AssociationGroupConfig,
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
} from '@nestjs/common';
import {
  AuthNPaasService,
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { DeliveryBaseReader } from './base-reader.service';
import { text, ids } from '../service-center/base-value';
import { ticket, contract, sysParam, serviceProject, ticketLog, staff } from './legacy/database/schema';
import {
  readDeliveryFieldValues,
  readContractDeliverySource,
  ACCEPTANCE_REQUIREMENT_LABELS,
  type DeliveryFieldValues,
  type ContractDeliverySource,
} from '@shared/delivery-source/delivery-fields';
import { TICKET_STATUS_LABELS, type TicketStatus } from '@shared/delivery-source/api.interface';
const CONFIG = 'delivery-project-associator',
  key = (id: string) => 'delivery-project-association:' + id;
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
  projectRecordId?: string;
  completedAt?: string;
  completedBy?: string;
};
const baseUrl = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
@Injectable()
export class ProjectAssociationService implements OnModuleInit, OnModuleDestroy {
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
      if (c.target === 'group' ? !c.chatId : !c.email) return;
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
    private readonly debugNotifications: DebugTaskNotificationService,
    private readonly acceptance: AcceptanceExecutionService,
    private readonly deliveryFields: DeliveryFieldsService,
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
    const config = await this.config();
    const job: Job = { ...config, state: 'pending', card: 'pending' };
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
    if (row && row.status === 'pending_project') return job;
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
    if (job.target !== 'group') return job.userId === user;
    if (!job.chatId) return false;
    const [id] = await this.auth.getBatchLarkUserIds([user]);
    return !!id && (await this.bot.groupMember(job.chatId, id));
  }
  private async allow(job: Job, user: string, roles: string[]) {
    if (
      !(await this.member(job, user)) &&
      !roles.some((r) => ['aiservice_admin', 'delivery_manager'].includes(r))
    )
      throw new ForbiddenException('仅目标群成员可办理本关联任务');
  }
  async get(id: string, user: string, roles: string[]) {
    const job = await this.job(id);
    await this.allow(job, user, roles);
    const [r] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    const [c] = r?.contractId
      ? await this.db
          .select({ docNo: contract.docNo, title: contract.title })
          .from(contract)
          .where(eq(contract.id, r.contractId))
      : [];
    return {
      job,
      contractNo: c?.docNo,
      contractName: c?.title,
      ticketNo: r?.ticketNo,
      revision: r?.deliveryRevision,
      projectId: r?.projectId,
      canRetry: roles.includes('aiservice_admin'),
      canComplete: job.state === 'pending' && (await this.member(job, user)),
    };
  }
  /** 整单查看：办理人（目标群成员/私聊收件人）与管理员可在关联页查看工单全量字段。 */
  async ticketView(id: string, user: string, roles: string[]) {
    const job = await this.job(id);
    if (!(await this.member(job, user)) && !roles.some((r) => ['aiservice_admin', 'delivery_manager'].includes(r)))
      throw new ForbiddenException('仅本任务办理人或管理员可查看工单详情');
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!row) throw new BadRequestException('工单不存在');
    const values: DeliveryFieldValues = readDeliveryFieldValues(row.deliveryFields);
    const [c] = row.contractId
      ? await this.db
          .select({ docNo: contract.docNo, title: contract.title })
          .from(contract)
          .where(eq(contract.id, row.contractId))
      : [];
    let contractSource: ContractDeliverySource | null = null;
    if (!values.manualSource) {
      const [full] = row.contractId
        ? await this.db
            .select({ deliverySource: contract.deliverySource })
            .from(contract)
            .where(eq(contract.id, row.contractId))
        : [];
      contractSource = full?.deliverySource ? readContractDeliverySource(full.deliverySource) : null;
    }
    const source = values.manualSource ?? contractSource;
    const debugLabels = { onsite: '线下调试', remote: '线上调试', none: '无需调试' } as const;
    const staffName = async (staffId: string | null) => {
      if (!staffId) return '';
      const [s] = await this.db
        .select({ name: staff.name })
        .from(staff)
        .where(eq(staff.id, staffId));
      return s?.name ?? '';
    };
    const status = row.status as TicketStatus;
    return {
      ticketNo: row.ticketNo,
      title: row.title,
      status: row.status,
      statusLabel: TICKET_STATUS_LABELS[status] ?? row.status,
      currentNode: row.currentNode ?? '',
      contractNo: c?.docNo ?? '',
      contractName: c?.title ?? '',
      salesName: source?.salesName ?? '',
      serviceLevel: values.serviceLevel,
      constructionText: row.needConstruction ? '需施工' : '无需施工',
      debugText: debugLabels[row.dispatchMode] ?? row.dispatchMode,
      acceptanceText: source?.acceptanceRequirement
        ? ACCEPTANCE_REQUIREMENT_LABELS[source.acceptanceRequirement]
        : '',
      orderNo: values.orderNo,
      serviceAddress:
        [row.province, row.city, row.district].filter(Boolean).join(' ') +
        (row.serviceAddress ? ' ' + row.serviceAddress : ''),
      parkingContact: values.parkingContact,
      parkingContactPhone: values.parkingContactPhone,
      operatorInfo: values.operatorInfo,
      operatorPhone: values.operatorPhone,
      plannedConstructionStart: values.plannedConstructionStart,
      plannedConstructionEnd: values.plannedConstructionEnd,
      projectManager: await staffName(values.projectManagerStaffId || null),
    };
  }
  async projects(id: string, user: string, roles: string[], keyword: string, cursor?: string) {
    await this.get(id, user, roles);
    if (keyword.length > 200) throw new BadRequestException('搜索内容过长');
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
    return {
      items: (page.items ?? []).map((r) => ({
        id: r.record_id,
        name: text(r.fields['项目名称']),
        address: text(r.fields['详细地址']),
      })),
      next: page.has_more ? page.page_token : null,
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
    if (!row || row.status !== 'pending_project')
      throw new BadRequestException('当前没有待关联项目任务');
    try {
      if (job.target === 'group' && !job.chatId)
        throw new BadRequestException('请先配置机器人接收群');
      const data = await this.bot.associationCard(
        job.target === 'group' ? job.chatId || '' : job.email || '',
        {
          config: { wide_screen_mode: true },
          header: {
            template: 'blue',
            title: { tag: 'plain_text', content: '交付工单：请关联合同和项目' },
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
                  '\n请从项目档案选择项目，提交后自动回填工单并启动适用节点。',
              },
            },
            {
              tag: 'action',
              actions: [
                {
                  tag: 'button',
                  type: 'primary',
                  text: { tag: 'plain_text', content: '关联项目' },
                  url: baseUrl + '/delivery/associate/' + id,
                },
              ],
            },
          ],
        },
        'assoc-' + id,
        job.target === 'group' ? 'chat_id' : 'email',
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
  async complete(id: string, input: unknown, user: string) {
    const p = z
      .object({
        projectRecordId: z.string().regex(/^rec[a-zA-Z0-9]+$/),
        revision: z.number().int().nonnegative(),
      })
      .strict()
      .safeParse(input);
    if (!p.success) throw new BadRequestException('请选择项目档案中的项目');
    const job = await this.voidIfDoomed(id, await this.job(id), user);
    if (job.state === 'voided') throw new ConflictException(job.voidReason ?? '关联任务已作废');
    if (!(await this.member(job, user)))
      throw new ForbiddenException('仅本任务目标群成员可关联项目');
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
    if (!pending || pending.status !== 'pending_project' || pending.deliveryRevision !== p.data.revision)
      throw new ConflictException('工单已更新，请刷新');
    const needsDirectDebugging = !pending.needConstruction && pending.dispatchMode !== 'none';
    const debugGrid = needsDirectDebugging ? await this.resolveDebuggingGrid(pending, user) : null;
    const acceptancePlan = !pending.needConstruction && pending.dispatchMode === 'none'
      ? await this.acceptance.plan(id)
      : null;
    await this.db.transaction(async (tx) => {
      const [r] = await tx.select().from(ticket).where(eq(ticket.id, id)).for('update');
      if (!r || r.status !== 'pending_project' || r.deliveryRevision !== p.data.revision)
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
      await tx
        .update(ticket)
        .set({
          projectId,
          title: text(f['项目名称']) + ' 交付服务',
          currentNode: node,
          status,
          handlerStaffId: debugGrid?.staffId ?? acceptancePlan?.staffId ?? null,
          ...(debugGrid ? {
            gridId: debugGrid.gridId,
            deliveryFields: {
              ...values,
              ...(r.deliveryFields as Record<string, unknown> | null),
              projectManagerStaffId: debugGrid.staffId,
              debugStaffId: debugGrid.staffId,
            },
          } : {}),
          deliveryRevision: p.data.revision + 1,
          updatedBy: user,
          updatedAt: new Date(),
          ...(skipped ? { closedAt: new Date() } : {}),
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
      if (debugGrid)
        await this.debugNotifications.enqueue(tx, id, debugGrid.staffId, user);
      await tx.insert(ticketLog).values({
        ticketId: id,
        action: 'project_association_completed',
        content: '办理人员完成合同与项目关联，已自动回填工单：' + text(f['项目名称']),
        operator: user,
      });
    });
    await this.debugNotifications.deliver(id);
    if (acceptancePlan) await this.acceptance.notify(id);
    await this.refreshCard(id);
    try {
      await this.providers.queue(id, user);
    } catch {
      /* Persisted association permits background recovery. */
    }
    return { success: true, projectId };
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
          title: { tag: 'plain_text', content: '交付工单：项目已关联' },
        },
        elements: [
          {
            tag: 'div',
            text: {
              tag: 'plain_text',
              content: '项目已回填原工单，适用节点已启动。办理时间：' + job.completedAt,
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
