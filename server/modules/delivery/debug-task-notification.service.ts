import { Injectable, Inject, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { AuthNPaasService, DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { DeliveryBotService } from './delivery-bot.service';
import { providerAssignmentGroup } from './provider-assignment-group';
import { staff, sysParam, ticket, ticketLog } from './legacy/database/schema';
import { readDeliveryFieldValues, resolveDebugBriefingFiles } from '@shared/delivery-source/delivery-fields';
import { assistBlockedReason } from '@shared/delivery-source/assist-eligibility';
import { debugPreparationMissing, isDebugPreparationComplete, isExternalDebugStaff } from './debug-preparation';

const prefix = 'delivery-debug-notification:';
const key = (id: string, staffId: string) => prefix + id + ':' + (staffId || 'unassigned');
const deliveryBase = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery';
const associationBase = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
export const debugAssociationUrl = (id: string) => associationBase + '/delivery/associate/' + id;
export const debugExecutionUrl = (id: string) =>
  deliveryBase + '/m/work/' + id + '?category=debugging&task=debugging';
export const debugBriefingUrl = (id: string) =>
  deliveryBase + '/debugging-briefing/' + id;
export const constructionExecutionUrl = (id: string) =>
  deliveryBase + '/m/work/' + id + '?category=construction&task=construction';

function cardEntry(label: string, url: string) {
  return {
    tag: 'action',
    actions: [{ tag: 'button', type: 'primary', text: { tag: 'plain_text', content: label }, url }],
  };
}

const externalKey = (id: string) => prefix + id + ':external-transfer';
const assistDispatchKey = (id: string) => prefix + id + ':assist-dispatch';
export type ExternalDebugTransfer = {
  requestId: string;
  revision: number;
  sourceStaffId: string;
  chatId?: string;
  assigneeName?: string;
  /** 本次外部转派完成时的资料快照；旧待办没有此字段，不用当前工单猜填。 */
  briefing?: {
    debugProjectList?: string;
    debugProjectListUrl?: string;
    debugProjectLists?: { name: string; url: string }[];
  };
};
type Job = {
  ticketId: string; staffId: string; operator: string;
  /** 缺省为调试服务商任务通知；assist = 协助调试服务商通知（同一张卡片通道，仅文案不同）。 */
  kind?: 'assist' | 'reassign' | 'external-transfer' | 'assist-dispatch' | 'construction-transfer' | 'debug-info' | 'debug-briefing' | 'project-change';
  dispatch?: { requestId: string; assigneeName?: string };
  transfer?: ExternalDebugTransfer;
  /** 补发序号：首次通知缺省（视为 0），转派通知每次补发加 1；参与消息 uuid 计算，保证补发卡片不被飞书按 uuid 去重吞掉。 */
  seq?: number;
  /** 项目变更通知：oldStaffId 为待作废的旧责任人；changeSequence 来自关联待办，保证 A→B→A 不重复轰炸。 */
  oldStaffId?: string;
  changeSequence?: number;
  changeNode?: string | null;
  changeStatus?: string;
  changeReason?: string;
  oldProjectName?: string;
  newProjectName?: string;
  changeVoided?: boolean;
  changePrimary?: boolean;
  changeHint?: string;
  state: 'pending' | 'sending' | 'sent' | 'failed' | 'cancelled' | 'completed';
  target?: 'personal' | 'group';
  attempts: number; nextAttemptAt?: string; messageId?: string; error?: string;
};

/** A transactional outbox: only newly associated orders (or an explicit reassignment)
 * enqueue a notification. Historical orders are never bulk-notified by a scan. */
@Injectable()
export class DebugTaskNotificationService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly bot: DeliveryBotService,
    private readonly auth: AuthNPaasService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.retryPending(), 60000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
  async enqueue(tx: PostgresJsDatabase, ticketId: string, staffId: string, operator: string, kind?: 'assist') {
    const job: Job = { ticketId, staffId, operator, state: 'pending', attempts: 0, ...(kind ? { kind } : {}) };
    await tx.insert(sysParam).values({
      paramKey: key(ticketId, staffId), paramValue: JSON.stringify(job), createdBy: operator,
    }).onConflictDoNothing();
  }
  async enqueuePreparation(tx: PostgresJsDatabase, ticketId: string, staffId: string, operator: string, revision: number) {
    if (!staffId) return;
    const job: Job = { ticketId, staffId, operator, kind: 'debug-info', state: 'pending', attempts: 0 };
    await tx.insert(sysParam).values({
      paramKey: prefix + ticketId + ':debug-info:' + revision + ':' + staffId,
      paramValue: JSON.stringify(job), createdBy: operator,
    }).onConflictDoNothing();
  }
  /** 施工派单未填调试服务商时，向当前调试服务商推送补充调试交底资料提醒。 */
  async enqueueBriefing(tx: PostgresJsDatabase, ticketId: string, staffId: string, operator: string, revision: number) {
    if (!staffId) return;
    const job: Job = { ticketId, staffId, operator, kind: 'debug-briefing', state: 'pending', attempts: 0 };
    await tx.insert(sysParam).values({
      paramKey: prefix + ticketId + ':briefing:' + revision + ':' + staffId,
      paramValue: JSON.stringify(job), createdBy: operator,
    }).onConflictDoNothing();
  }
  /** 每次明确提交协助派单均独立发卡，工单版本同时保证同一请求重试不会重复入队。 */
  async enqueueAssist(tx: PostgresJsDatabase, ticketId: string, staffId: string, operator: string, revision: number) {
    const job: Job = { ticketId, staffId, operator, kind: 'assist', state: 'pending', attempts: 0 };
    await tx.insert(sysParam).values({
      paramKey: prefix + ticketId + ':assist:' + revision,
      paramValue: JSON.stringify(job), createdBy: operator,
    }).onConflictDoNothing();
  }
  async getAssistDispatch(id: string) {
    const [record] = await this.db.select().from(sysParam).where(eq(sysParam.paramKey, assistDispatchKey(id)));
    if (!record) return null;
    const job = JSON.parse(record.paramValue) as Job;
    return job.kind === 'assist-dispatch' && job.dispatch ? { record, job, dispatch: job.dispatch } : null;
  }
  async enqueueAssistDispatch(tx: PostgresJsDatabase, ticketId: string, operator: string, requestId: string) {
    const job: Job = { ticketId, operator, staffId: '', kind: 'assist-dispatch', dispatch: { requestId }, state: 'pending', attempts: 0 };
    const paramValue = JSON.stringify(job);
    await tx.insert(sysParam).values({ paramKey: assistDispatchKey(ticketId), paramValue, createdBy: operator })
      .onConflictDoUpdate({ target: sysParam.paramKey, set: { paramValue, updatedAt: new Date() } });
  }
  async completeAssistDispatch(tx: PostgresJsDatabase, current: NonNullable<Awaited<ReturnType<DebugTaskNotificationService['getAssistDispatch']>>>, assigneeName: string) {
    return tx.update(sysParam).set({
      paramValue: JSON.stringify({ ...current.job, state: 'completed', dispatch: { ...current.dispatch, assigneeName } }),
      updatedAt: new Date(),
    }).where(and(eq(sysParam.id, current.record.id), eq(sysParam.paramValue, current.record.paramValue))).returning({ id: sysParam.id });
  }
  async enqueueTransfer(tx: PostgresJsDatabase, ticketId: string, staffId: string, operator: string) {
    const paramKey = key(ticketId, staffId);
    const [existing] = await tx.select().from(sysParam).where(eq(sysParam.paramKey, paramKey));
    const previous = existing ? JSON.parse(existing.paramValue) as Job : null;
    const job: Job = {
      ticketId, staffId, operator, kind: 'reassign', state: 'pending', attempts: 0,
      ...(previous ? { seq: (previous.seq ?? 0) + 1 } : {}),
    };
    const paramValue = JSON.stringify(job);
    await tx.insert(sysParam).values({ paramKey, paramValue, createdBy: operator })
      .onConflictDoUpdate({ target: sysParam.paramKey, set: { paramValue, updatedAt: new Date() } });
  }

  async enqueueExecution(
    tx: PostgresJsDatabase,
    ticketId: string,
    staffId: string,
    operator: string,
    revision: number,
  ) {
    if (!staffId) return;
    const job: Job = { ticketId, staffId, operator, state: 'pending', attempts: 0 };
    await tx.insert(sysParam).values({
      paramKey: prefix + ticketId + ':execution:' + revision + ':' + staffId,
      paramValue: JSON.stringify(job), createdBy: operator,
    }).onConflictDoNothing();
  }
  /** 项目负责人补齐准备后，向调试服务商推送调试执行工单。 */
  async notifyExecutionReady(id: string, operator: string): Promise<boolean> {
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!row || row.ticketType !== 'delivery' || row.dispatchMode === 'none' ||
      !['construction', 'debugging'].includes(row.currentNode ?? '') ||
      ['pending_project', 'completed', 'closed', 'cancelled'].includes(row.status) ||
      !isDebugPreparationComplete(row)) return false;
    const values = readDeliveryFieldValues(row.deliveryFields);
    const staffId = values.debugStaffId || (row.currentNode === 'debugging' ? row.handlerStaffId ?? '' : '');
    if (!staffId) return false;
    await this.enqueueExecution(this.db, id, staffId, operator, row.deliveryRevision ?? 0);
    await this.deliver(id);
    return true;
  }

  private async projectChangeRecipients(row: typeof ticket.$inferSelect): Promise<string[]> {
    const values = readDeliveryFieldValues(row.deliveryFields);
    const status = row.status ?? '';
    const node = row.currentNode ?? '';
    if (['completed', 'closed', 'cancelled', 'pending_debug_approval'].includes(status)) return [];
    const manager = values.projectManagerStaffId || '';
    const construction = values.constructionStaffId || '';
    const assignedDebug = values.debugStaffId || (node === 'debugging' ? row.handlerStaffId ?? '' : '');
    let debug = '';
    if (assignedDebug && row.dispatchMode !== 'none') {
      const [person] = await this.db.select().from(staff).where(eq(staff.id, assignedDebug));
      debug = isExternalDebugStaff(person) ? manager : assignedDebug;
    }
    const add = (list: string[], id?: string) => {
      const value = (id ?? '').trim();
      if (value && !list.includes(value)) list.push(value);
    };
    const recipients: string[] = [];
    if (status === 'pending_project') {
      add(recipients, manager);
      return recipients;
    }
    if (status === 'pending_dispatch') {
      // 待施工派单仅更新原工单信息，不推送施工人员；非施工节点的历史状态仍告知项目负责人。
      if (node !== 'construction') add(recipients, manager);
      return recipients;
    }
    if (status === 'pending_subsystem') {
      add(recipients, manager);
      return recipients;
    }
    if (status === 'pending_construction') {
      add(recipients, construction);
      add(recipients, debug || manager);
      return recipients;
    }
    if (status === 'pending_debugging') {
      add(recipients, debug || manager);
      return recipients;
    }
    if (['pending_accept', 'accepted', 'appointed'].includes(status)) {
      add(recipients, debug || manager);
      if (node === 'construction') add(recipients, construction);
      return recipients;
    }
    add(recipients, debug || manager);
    add(recipients, construction);
    return recipients;
  }

  async notifyProjectChanged(id: string, operator: string, change: {
    changeSequence: number; changeReason: string;
    oldProjectName: string; newProjectName: string; oldStaffId?: string;
  }) {
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!row || row.ticketType !== 'delivery' ||
        ['completed', 'closed', 'cancelled', 'pending_debug_approval'].includes(row.status ?? '') ||
        change.changeSequence <= 0) return false;
    const recipients = await this.projectChangeRecipients(row);
    if (!recipients.length) {
      // 无需推送新通知的节点：只刷新已发出的工单卡片信息。
      await this.refreshSentCards(row);
      return false;
    }
    const oldPerson = change.oldStaffId && !recipients.includes(change.oldStaffId)
      ? (await this.db.select().from(staff).where(eq(staff.id, change.oldStaffId)))[0]
      : undefined;
    const oldStaffId = oldPerson?.id;
    const changeHint = row.status === 'pending_subsystem' ||
      (row.status === 'pending_dispatch' && row.currentNode === 'debugging')
      ? '请核对新项目资料及子系统关联。'
      : '请按新项目办理后续事项。';
    let enqueued = false;
    for (const [index, staffId] of recipients.entries()) {
      const job: Job = {
        ticketId: id,
        staffId,
        changeNode: row.currentNode,
        changeStatus: row.status,
        oldStaffId,
        operator,
        kind: 'project-change',
        changeSequence: change.changeSequence,
        changeReason: change.changeReason,
        oldProjectName: change.oldProjectName,
        newProjectName: change.newProjectName,
        changePrimary: index === 0,
        changeHint,
        state: 'pending',
        attempts: 0,
        target: 'personal',
      };
      const paramKey = this.projectChangeKey(id, change.changeSequence, staffId);
      const paramValue = JSON.stringify(job);
      await this.db.insert(sysParam).values({ paramKey, paramValue, createdBy: operator })
        .onConflictDoNothing();
      await this.send(paramKey, paramValue);
      enqueued = true;
    }
    return enqueued;
  }

  async enqueueConstructionTransfer(
    tx: PostgresJsDatabase,
    ticketId: string,
    staffId: string,
    operator: string,
    revision: number,
  ) {
    const job: Job = {
      ticketId, staffId, operator, kind: 'construction-transfer',
      state: 'pending', attempts: 0,
    };
    await tx.insert(sysParam).values({
      paramKey: prefix + ticketId + ':construction-transfer:' + revision,
      paramValue: JSON.stringify(job),
      createdBy: operator,
    }).onConflictDoNothing();
  }
  /** 作废某个已不再负责本单的调试通知，避免旧外派人员继续保留可办理任务。 */
  async cancelForStaff(tx: PostgresJsDatabase, ticketId: string, staffId: string, operator: string) {
    if (!staffId) return;
    const rows = await tx.select().from(sysParam).where(
      sql`${sysParam.paramKey} LIKE ${prefix + ticketId + ':%'}`,
    );
    for (const row of rows) {
      let job: Job;
      try {
        job = JSON.parse(row.paramValue) as Job;
      } catch {
        continue;
      }
      if (job.staffId !== staffId || ['cancelled', 'completed'].includes(job.state)) continue;
      await tx.update(sysParam).set({
        paramValue: JSON.stringify({ ...job, state: 'cancelled' }),
        updatedBy: operator,
        updatedAt: new Date(),
      }).where(and(eq(sysParam.id, row.id), eq(sysParam.paramValue, row.paramValue)));
    }
  }

  async resendAssociationAddress(
    ticketId: string,
    operator: string,
    gridManager?: { staffId: string | null; gridId: string | null },
  ) {
    const paramKey = 'delivery-project-association:' + ticketId;
    const [record] = await this.db.select().from(sysParam).where(eq(sysParam.paramKey, paramKey));
    if (!record) return false;
    const current = JSON.parse(record.paramValue) as {
      mode?: string; gridStaffId?: string; gridId?: string; target?: string; chatId?: string;
      email?: string; name: string; state: string; card: string; addressSeq?: number;
      attempts?: number; nextAttemptAt?: string; messageId?: string; cardError?: string;
    };
    type AddressJob = typeof current & { card: 'pending' | 'sending' | 'sent' | 'failed' };
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, ticketId));
    if (current.state !== 'pending' || current.card === 'sending' ||
      !row || row.status !== 'pending_project' || row.ticketType !== 'delivery')
      return false;
    const job: AddressJob = {
      ...current,
      addressSeq: (current.addressSeq ?? 0) + 1,
      card: 'pending' as const,
      attempts: 0,
    };
    delete (job as { nextAttemptAt?: string }).nextAttemptAt;
    delete (job as { cardError?: string }).cardError;
    const serviceAddress = readDeliveryFieldValues(row.deliveryFields).serviceAddress || row.serviceAddress || '';
    let receiver = '';
    let receiverType: 'user_id' | 'chat_id' | 'email' = 'email';
    try {
      if (job.mode === 'grid-preparation') {
        if (!gridManager?.staffId) throw new Error('服务地址未匹配到网格员');
        const [person] = await this.db.select().from(staff).where(eq(staff.id, gridManager.staffId));
        if (!person || person.status !== 'active') throw new Error('匹配到的网格员未启用');
        if (!person.platformUserId) throw new Error('匹配到的网格员未绑定飞书账号');
        const [larkUserId] = await this.auth.getBatchLarkUserIds([person.platformUserId]);
        if (!larkUserId) throw new Error('本单网格员尚未绑定可接收飞书通知的账号');
        Object.assign(job, { gridStaffId: gridManager.staffId, gridId: gridManager.gridId ?? undefined });
        receiver = larkUserId;
        receiverType = 'user_id';
      } else if (job.target === 'group') {
        if (!job.chatId) throw new Error('请先配置机器人接收群');
        receiver = job.chatId;
        receiverType = 'chat_id';
      } else {
        if (!job.email) throw new Error('关联办理人缺少邮箱');
        receiver = job.email;
      }
      job.name = job.mode === 'grid-preparation'
        ? (await this.db.select({ name: staff.name }).from(staff)
            .where(eq(staff.id, gridManager?.staffId ?? '')).limit(1))[0]?.name ?? job.name
        : job.name;
      const result = await this.bot.associationCard(receiver, {
        config: { wide_screen_mode: true },
        header: { template: 'blue', title: { tag: 'plain_text', content: '交付工单：服务地址已更新' } },
        elements: [
          { tag: 'div', text: { tag: 'plain_text', content: '工单号：' + row.ticketNo + '\n' + row.title +
            '\n服务地址：' + serviceAddress + '\n请确认关联项目和子系统仍与最新地址一致。' } },
          cardEntry('继续关联', associationBase + '/delivery/associate/' + ticketId),
        ],
      }, 'assoc-' + ticketId + ':' + job.addressSeq, receiverType);
      job.card = 'sent';
      job.messageId = String(result.message_id ?? '');
      delete job.cardError;
    } catch (error) {
      job.card = 'failed';
      job.attempts += 1;
      job.nextAttemptAt = new Date(Date.now() + Math.min(600000, 30000 * 2 ** job.attempts)).toISOString();
      job.cardError = error instanceof Error ? error.message : '飞书消息发送失败';
    }
    await this.db.update(sysParam).set({
      paramValue: JSON.stringify(job), updatedBy: operator, updatedAt: new Date(),
    }).where(eq(sysParam.id, record.id));
    await this.db.insert(ticketLog).values({
      ticketId, operator, action: 'project_association_address_refresh',
      content: job.card === 'sent'
        ? '服务地址变更后已刷新项目关联卡片'
        : '服务地址变更后项目关联卡片刷新失败：' + job.cardError,
    });
    return job.card === 'sent';
  }

  async getExternalTransfer(id: string) {
    const [record] = await this.db.select().from(sysParam).where(eq(sysParam.paramKey, externalKey(id)));
    if (!record) return null;
    const job = JSON.parse(record.paramValue) as Job;
    return job.kind === 'external-transfer' && job.transfer
      ? { record, job, transfer: job.transfer }
      : null;
  }

  async enqueueExternalTransfer(tx: PostgresJsDatabase, ticketId: string, operator: string, transfer: ExternalDebugTransfer) {
    const paramKey = externalKey(ticketId);
    const job: Job = {
      ticketId, operator, staffId: transfer.sourceStaffId, kind: 'external-transfer',
      transfer, state: 'pending', attempts: 0,
    };
    const paramValue = JSON.stringify(job);
    await tx.insert(sysParam).values({ paramKey, paramValue, createdBy: operator })
      .onConflictDoUpdate({ target: sysParam.paramKey, set: { paramValue, updatedAt: new Date() } });
  }

  async retryExternalTransfer(current: NonNullable<Awaited<ReturnType<DebugTaskNotificationService['getExternalTransfer']>>>) {
    const { job, record } = current;
    if (job.state !== 'failed') return;
    const retry: Job = { ...job, state: 'pending', attempts: 0 };
    delete retry.nextAttemptAt;
    await this.db.update(sysParam)
      .set({ paramValue: JSON.stringify(retry), updatedAt: new Date() })
      .where(and(eq(sysParam.id, record.id), eq(sysParam.paramValue, record.paramValue)));
  }

  async completeExternalTransfer(
    tx: PostgresJsDatabase,
    current: NonNullable<Awaited<ReturnType<DebugTaskNotificationService['getExternalTransfer']>>>,
    assigneeName: string,
    briefing: NonNullable<ExternalDebugTransfer['briefing']>,
  ) {
    const { job, transfer, record } = current;
    return tx.update(sysParam).set({
      paramValue: JSON.stringify({ ...job, state: 'completed', transfer: { ...transfer, assigneeName, briefing } }),
      updatedAt: new Date(),
    }).where(and(eq(sysParam.id, record.id), eq(sysParam.paramValue, record.paramValue))).returning({ id: sysParam.id });
  }

  async queueCurrent(id: string, operator: string) {
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!row || row.ticketType !== 'delivery' || row.dispatchMode === 'none' ||
        !['construction','debugging'].includes(row.currentNode ?? '') || ['pending_dispatch','pending_project','completed', 'closed', 'cancelled'].includes(row.status)) return;
    await this.enqueue(this.db, id, readDeliveryFieldValues(row.deliveryFields).debugStaffId, operator);
    await this.deliver(id);
  }
  /** 转派通知补发（仅供调试转派通知入口调用，queueCurrent 的既有调用方不受影响）：
   * 当前调试服务商没有通知记录时按原逻辑排队；已有记录为 sent / cancelled 时按 seq+1 重新排队并发送；
   * pending / sending / failed 交给原有重试机制，不重复排队。 */
  async queueResend(id: string, operator: string): Promise<'queued' | 'preparation' | 'resent' | 'skipped' | 'ineligible'> {
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!row || row.ticketType !== 'delivery' || row.dispatchMode === 'none' ||
        !['construction','debugging'].includes(row.currentNode ?? '') || ['pending_dispatch','pending_project','completed', 'closed', 'cancelled'].includes(row.status)) return 'ineligible';
    const staffId = readDeliveryFieldValues(row.deliveryFields).debugStaffId, paramKey = key(id, staffId);
    if (!isDebugPreparationComplete(row)) {
      const target = await this.preparationTargetId(readDeliveryFieldValues(row.deliveryFields));
      if (target) await this.enqueuePreparation(this.db, id, target, operator, (row.deliveryRevision ?? 0) + 1);
      await this.deliver(id);
      return 'preparation';
    }
    const [existing] = await this.db.select().from(sysParam).where(eq(sysParam.paramKey, paramKey));
    if (existing) {
      const job = JSON.parse(existing.paramValue) as Job;
      if (!['sent', 'cancelled'].includes(job.state)) return 'skipped';
      const resend: Job = { ticketId: id, staffId, operator, state: 'pending', attempts: 0, seq: (job.seq ?? 0) + 1 };
      const claimed = await this.db.update(sysParam).set({ paramValue: JSON.stringify(resend), updatedAt: new Date() })
        .where(and(eq(sysParam.paramKey, paramKey), eq(sysParam.paramValue, existing.paramValue))).returning({ id: sysParam.id });
      if (!claimed.length) return 'skipped';
    } else {
      await this.enqueue(this.db, id, staffId, operator);
    }
    await this.deliver(id);
    return existing ? 'resent' : 'queued';
  }
  async deliver(id: string) {
    try { await this.deliverPending(id); } catch { /* The transactional outbox remains retryable. */ }
  }
  private projectChangeKey(id: string, changeSequence: number, staffId: string) {
    return prefix + id + ':project-change:' + changeSequence + ':' + staffId;
  }
  private async deliverPending(id: string) {
    const rows = await this.db.select().from(sysParam).where(
      sql`${sysParam.paramKey} LIKE ${prefix + id + ':%'}`,
    );
    for (const row of rows) await this.send(row.paramKey, row.paramValue);
  }
  private async retryPending() {
    if (this.running) return;
    this.running = true;
    try {
      const rows = await this.db.select().from(sysParam).where(sql`
        ${sysParam.paramKey} LIKE ${prefix + '%'}
        AND ${sysParam.paramValue}::jsonb->>'state' IN ('pending','sending','failed')
        AND COALESCE((${sysParam.paramValue}::jsonb->>'attempts')::int,0)<5
      `).limit(100);
      for (const row of rows) await this.send(row.paramKey, row.paramValue);
    } catch { /* Persistent pending jobs remain available for the next retry. */ }
    finally { this.running = false; }
  }
  private preparationTargetId(current: ReturnType<typeof readDeliveryFieldValues>): string {
    return current.projectManagerStaffId || '';
  }
  private async redirectToPreparation(
    row: typeof ticket.$inferSelect,
    current: ReturnType<typeof readDeliveryFieldValues>,
    job: Job,
    paramKey: string,
    leased: string,
  ) {
    const target = await this.preparationTargetId(current);
    const cancelled: Job = { ...job, state: 'cancelled' };
    await this.db.update(sysParam).set({ paramValue: JSON.stringify(cancelled), updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, paramKey), eq(sysParam.paramValue, leased)));
    if (target) await this.enqueuePreparation(this.db, row.id, target, job.operator, (row.deliveryRevision ?? 0) + 1);
    await this.deliver(row.id);
  }
  private async voidOldPreparationCard(row: typeof ticket.$inferSelect, job: Job) {
    const paramKey = 'delivery-project-association:' + row.id;
    const [association] = await this.db.select().from(sysParam).where(eq(sysParam.paramKey, paramKey));
    if (!association) return;
    const originalParamValue = association.paramValue;
    const oldJob = JSON.parse(association.paramValue) as {
      messageId?: string; state?: string; changeVoided?: boolean;
    };
    if (!oldJob.messageId || oldJob.state === 'voided' || oldJob.changeVoided) return;
    await this.bot.updateCard(oldJob.messageId, {
      header: { template: 'grey', title: { tag: 'plain_text', content: '交付工单：关联/准备待办已作废' } },
      elements: [
        { tag: 'div', text: { tag: 'plain_text', content:
          '工单号：' + row.ticketNo + '\n项目已由「' + (job.oldProjectName ?? '') + '」变更为「' +
          (job.newProjectName ?? '') + '」，原待办不再适用。' } },
      ],
    });
    const voided = { ...oldJob, changeVoided: true };
    association.paramValue = JSON.stringify(voided);
    const saved = await this.db.update(sysParam).set({ paramValue: association.paramValue, updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, paramKey), eq(sysParam.paramValue, originalParamValue))).returning({ id: sysParam.id });
    if (!saved.length) association.paramValue = JSON.stringify(oldJob);
  }
  private async refreshSentCards(row: typeof ticket.$inferSelect) {
    const rows = await this.db.select().from(sysParam).where(
      sql`${sysParam.paramKey} LIKE ${'delivery-debug-notification:' + row.id + ':%'} OR ${sysParam.paramKey} LIKE ${'delivery-construction-notification:' + row.id + ':%'}`,
    );
    for (const record of rows) {
      const job = JSON.parse(record.paramValue) as Job;
      if (job.state !== 'sent' || !job.messageId) continue;
      const preparation = job.kind === 'debug-info';
      const briefing = job.kind === 'debug-briefing';
      await this.bot.updateCard(job.messageId, {
        config: { wide_screen_mode: true },
        header: { template: 'blue', title: { tag: 'plain_text', content: preparation ? '交付工单：请补齐调试准备信息' : briefing ? '交付工单：请补充调试交底资料' : '交付工单：任务信息已更新' } },
        elements: [
          { tag: 'div', text: { tag: 'plain_text', content: '工单号：' + row.ticketNo + '\n' + row.title + '\n项目已变更，请以最新项目信息办理。' } },
          preparation
            ? cardEntry('继续关联', debugAssociationUrl(row.id))
            : briefing
              ? cardEntry('补充调试交底资料', debugBriefingUrl(row.id))
              : cardEntry('查看执行工单', debugExecutionUrl(row.id)),
        ],
      });
    }
  }
  /** 飞书按 uuid 对消息去重：首次通知（seq 缺省）的 uuid 与历史完全一致，补发（seq>0）把序号拼入计算，保证每次补发都是新消息。 */
  private uuid(prefix: string, job: Job, paramKey: string) {
    const identity = job.dispatch?.requestId ?? job.transfer?.requestId ?? job.seq;
    return prefix + createHash('sha256').update(identity ? paramKey + ':' + identity : paramKey).digest('hex').slice(0, 32);
  }
  private async send(paramKey: string, original: string) {
    const job = JSON.parse(original) as Job;
    if (['sent', 'cancelled', 'completed'].includes(job.state) || job.attempts >= 5 ||
        (job.nextAttemptAt && Date.parse(job.nextAttemptAt) > Date.now())) return;
    const leased = JSON.stringify({ ...job, state: 'sending', nextAttemptAt: new Date(Date.now() + 120000).toISOString() });
    const claimed = await this.db.update(sysParam).set({ paramValue: leased, updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, paramKey), eq(sysParam.paramValue, original))).returning({ id: sysParam.id });
    if (!claimed.length) return;
    try {
      const [row] = await this.db.select().from(ticket).where(eq(ticket.id, job.ticketId));
      const current = readDeliveryFieldValues(row?.deliveryFields);
      if (job.kind === 'project-change' && row) {
        const [association] = await this.db.select().from(sysParam)
          .where(eq(sysParam.paramKey, 'delivery-project-association:' + row.id));
        const associationJob = association ? JSON.parse(association.paramValue) as Job : null;
        // 旧任务没有节点快照，重试时无法确认原办理范围。改派后也不把原卡转发给新人。
        if (row.ticketType !== 'delivery' || !associationJob || associationJob.changeSequence !== job.changeSequence ||
            job.changeNode !== row.currentNode || job.changeStatus !== row.status ||
            ['completed', 'closed', 'cancelled'].includes(row.status)) {
          job.state = 'cancelled';
        }
      }
      const isConstructionTransfer = job.kind === 'construction-transfer';
      if (job.kind === 'project-change' && job.state === 'cancelled') {
        await this.db.update(sysParam).set({ paramValue: JSON.stringify(job), updatedAt: new Date() })
          .where(and(eq(sysParam.paramKey, paramKey), eq(sysParam.paramValue, leased)));
        return;
      }
      const expectedStaffId = job.kind === 'assist'
        ? current.assistDebugStaffId
        : isConstructionTransfer
          ? current.constructionStaffId
          : current.debugStaffId;
      const staffChanged = job.kind === 'project-change'
        ? !(row && (await this.projectChangeRecipients(row)).includes(job.staffId))
        : job.kind !== 'assist-dispatch' && job.kind !== 'debug-info' && expectedStaffId !== job.staffId;
      const pendingProjectTransfer = row?.ticketType === 'delivery' && row.status === 'pending_project' &&
        row.dispatchMode !== 'none' && (job.kind === 'reassign' || job.kind === 'external-transfer');
      const pendingPreparationCard = job.kind === 'debug-info';
      const pendingBriefingCard = job.kind === 'debug-briefing';
      const projectChangeCard = job.kind === 'project-change';
      // 协助调试任务只认工单当前的协助调试服务商；改派后旧任务取消。
      const isAssist = job.kind === 'assist' || job.kind === 'assist-dispatch';
      const invalid = isAssist
        ? (!row || !!assistBlockedReason(row))
          : (!row || (!(pendingProjectTransfer || pendingPreparationCard || pendingBriefingCard || projectChangeCard) && (row.ticketType !== 'delivery' ||
          (isConstructionTransfer
            ? (row.currentNode !== 'construction' ||
              !['pending_dispatch','pending_construction','pending_accept','accepted','appointed','in_progress'].includes(row.status))
            : (row.dispatchMode === 'none' || !['construction','debugging'].includes(row.currentNode ?? ''))) ||
          row.dispatchMode === 'none' || !['construction','debugging'].includes(row.currentNode ?? '') ||
          (isConstructionTransfer
            ? ['pending_dispatch','pending_project','completed', 'closed', 'cancelled'].includes(row.status)
            : ['pending_project','completed', 'closed', 'cancelled'].includes(row.status)))));
      if (invalid || staffChanged || !row) {
        job.state = 'cancelled';
      } else if (job.kind === 'debug-briefing') {
        const [person] = await this.db.select().from(staff).where(eq(staff.id, job.staffId));
        if (
          row.ticketType !== 'delivery' || row.dispatchMode === 'none' ||
          ['completed', 'closed', 'cancelled'].includes(row.status) ||
          resolveDebugBriefingFiles(current).length > 0 ||
          !person || person.status !== 'active' || !person.platformUserId
        ) {
          job.state = 'cancelled';
        } else {
          const [receiver] = await this.auth.getBatchLarkUserIds([person.platformUserId]);
          if (!receiver) throw new Error('调试服务商飞书身份未匹配，通知待重试');
          const result = await this.bot.associationCard(receiver, {
            config: { wide_screen_mode: true },
            header: { template: 'blue', title: { tag: 'plain_text', content: '交付工单：请补充调试交底资料' } },
            elements: [
              { tag: 'div', text: { tag: 'plain_text', content: '工单号：' + row.ticketNo + '\n' + row.title +
                '\n施工派单未指定调试服务商，请补充调试交底资料后继续调试。' } },
              cardEntry('补充调试交底资料', debugBriefingUrl(row.id)),
            ],
          }, this.uuid('debug-briefing-', job, paramKey), 'user_id');
          job.state = 'sent'; job.target = 'personal'; job.messageId = result.message_id; delete job.error;
        }
      } else if (job.kind === 'debug-info') {
        if (isDebugPreparationComplete(row)) {
          job.state = 'cancelled';
        } else {
          const assignedStaffId = current.debugStaffId ||
            (row.currentNode === 'debugging' ? row.handlerStaffId ?? '' : '');
          const people = assignedStaffId ? await this.db.select().from(staff)
            .where(inArray(staff.id, [...new Set([assignedStaffId, job.staffId]
              .filter((value): value is string => !!value))])) : [];
          const assigned = people.find(person => person.id === assignedStaffId);
          const person = people.find(item => item.id === job.staffId);
          const expectedStaffId = current.projectManagerStaffId;
          if (!assigned || !person || person.status !== 'active' || job.staffId !== expectedStaffId ||
              isExternalDebugStaff(person)) {
            job.state = 'cancelled';
          } else if (!person.platformUserId) {
            throw new Error('调试准备填写目标飞书账号未绑定，通知待重试');
          } else {
            const [receiver] = await this.auth.getBatchLarkUserIds([person.platformUserId]);
            if (!receiver) throw new Error('调试准备填写目标飞书身份未匹配，通知待重试');
            // 缺失项完整列出（含关联项目），项目未关联时卡片明确提示先关联项目；
            // 继续关联入口直达同一关联页，项目负责人可一次性补齐全部准备字段。
            const missing = debugPreparationMissing(row).join('、');
            if (!missing) {
              job.state = 'cancelled';
            } else {
              const result = await this.bot.associationCard(receiver, {
                config: { wide_screen_mode: true },
                header: { template: 'blue', title: { tag: 'plain_text', content: '交付工单：请补齐调试准备信息' } },
                elements: [
                  { tag: 'div', text: { tag: 'plain_text', content: '工单号：' + row.ticketNo + '\n' + row.title +
                    '\n缺少：' + missing + '\n请在关联页补齐后继续调试。' } },
                  cardEntry('继续关联', debugAssociationUrl(row.id)),
                ],
              }, this.uuid('debug-info-', job, paramKey), 'user_id');
              job.state = 'sent'; job.target = 'personal'; job.messageId = result.message_id; delete job.error;
            }
          }
        }
      } else if (job.kind === 'assist-dispatch') {
        const chatId = await providerAssignmentGroup(this.db);
        const result = await this.bot.associationCard(chatId, {
          config: { wide_screen_mode: true },
          header: { template: 'blue', title: { tag: 'plain_text', content: '交付工单：协助调试服务商派单' } },
          elements: [
            { tag: 'div', text: { tag: 'plain_text', content: '工单号：' + row.ticketNo + '\n' + row.title + '\n请填写协助调试服务商。提交后回填工单，并通知所选人员查看执行工单。' } },
            cardEntry('填写协助调试服务商', deliveryBase + '/debugging-assist/' + row.id + '/' + job.dispatch!.requestId),
          ],
        }, this.uuid('debug-dispatch-', job, paramKey), 'chat_id');
        job.state = 'sent'; job.messageId = result.message_id; delete job.error;
      } else if (job.kind === 'external-transfer') {
        const transfer = job.transfer!;
        if (transfer.revision !== (row.deliveryRevision ?? 0)) {
          job.state = 'cancelled';
        } else {
          const chatId = await providerAssignmentGroup(this.db);
          const result = await this.bot.associationCard(chatId, {
            config: { wide_screen_mode: true },
            header: { template: 'blue', title: { tag: 'plain_text', content: '交付工单：外部调试转派待办理' } },
            elements: [
              { tag: 'div', text: { tag: 'plain_text', content: '工单号：' + row.ticketNo + '\n' + row.title + '\n请施工组选择新的外部调试服务商和调试交底资料并提交。提交后共同回填工单，并通知已绑定账号的调试服务商；未绑定账号时请转交执行工单链接。' } },
              cardEntry('办理外部转派', deliveryBase + '/debugging-transfer/' + row.id + '/' + transfer.requestId),
            ],
          }, this.uuid('debug-external-', job, paramKey), 'chat_id');
          transfer.chatId = chatId;
          job.state = 'sent';
          job.messageId = result.message_id;
          delete job.error;
        }
      } else if (job.kind === 'project-change') {
        const [person] = job.staffId
          ? await this.db.select().from(staff).where(eq(staff.id, job.staffId))
          : [];
        if (!person || person.status !== 'active' || !person.platformUserId) {
          throw new Error('项目变更通知责任人飞书账号未绑定，通知待重试');
        }
        const [receiver] = await this.auth.getBatchLarkUserIds([person.platformUserId]);
        if (!receiver) throw new Error('项目变更通知责任人飞书身份未匹配，通知待重试');
        const result = await this.bot.associationCard(receiver, {
          config: { wide_screen_mode: true },
          header: { template: 'blue', title: { tag: 'plain_text', content: '交付工单：项目已变更' } },
          elements: [
            { tag: 'div', text: { tag: 'plain_text', content:
              '工单号：' + row.ticketNo +
              '\n新项目：' + (job.newProjectName ?? row.projectId) +
              '\n原项目：' + (job.oldProjectName ?? '') +
              (job.changeReason ? '\n变更原因：' + job.changeReason : '') +
              '\n' + (job.changeHint ?? '请按新项目办理后续事项。') } },
            cardEntry('办理入口', isConstructionTransfer ? constructionExecutionUrl(row.id) : debugExecutionUrl(row.id)),
          ],
        }, this.uuid('project-change-', job, paramKey), 'user_id');
        if (job.changePrimary) {
          if (job.oldStaffId) await this.voidOldPreparationCard(row, job);
          await this.refreshSentCards(row);
        }
        job.state = 'sent'; job.target = 'personal'; job.messageId = result.message_id; delete job.error;
      } else {
        const [person] = await this.db.select().from(staff).where(eq(staff.id, job.staffId));
        if (!person || person.status !== 'active') {
          // 人员已停用/不存在：任务已失效，取消通知。
          job.state = 'cancelled';
        } else if (!person.platformUserId) {
          if (!isConstructionTransfer && !isDebugPreparationComplete(row)) {
            await this.redirectToPreparation(row, current, job, paramKey, leased);
            return;
          }
          if (job.kind === 'assist') throw new Error('协助调试服务商飞书账号未绑定，个人通知待重试');
          if (job.kind === 'reassign') throw new Error('新调试服务商飞书账号未绑定，转派通知待重试');
          // 底表落库人员暂无飞书账号：跳过个人通知，改发服务商确认群留痕，避免空转重试。
          const [cfg] = await this.db
            .select()
            .from(sysParam)
            .where(eq(sysParam.paramKey, 'delivery-provider-group'));
          const chatId = cfg ? (JSON.parse(cfg.paramValue) as { chatId?: string }).chatId : '';
          if (!chatId) throw new Error('服务商确认群未配置，调试任务通知待重试');
          const result = await this.bot.associationCard(
            chatId,
            {
              config: { wide_screen_mode: true },
              header: { template: 'blue', title: { tag: 'plain_text', content: isConstructionTransfer
                ? '交付工单：施工任务身份待核对'
                : '交付工单：调试任务身份待核对' } },
              elements: [
                { tag: 'div', text: { tag: 'plain_text', content: '工单号：' + row.ticketNo + '\n' + row.title + '\n当前选定的' + (isConstructionTransfer ? '施工' : '调试') + '服务人员档案「' + person.name + '」缺少可用登录账号关联，请核对服务人员来源及绑定。' } },
                cardEntry('查看执行工单', isConstructionTransfer ? constructionExecutionUrl(row.id) : debugExecutionUrl(row.id)),
              ],
            },
            this.uuid('debug-group-', job, paramKey),
            'chat_id',
          );
          job.state = 'sent'; job.target = 'group'; job.messageId = result.message_id; delete job.error;
        } else {
          const [receiver] = await this.auth.getBatchLarkUserIds([person.platformUserId]);
          if (!receiver) throw new Error('调试服务商飞书身份未匹配，通知待重试');
          if (!isConstructionTransfer && !isDebugPreparationComplete(row)) {
            await this.redirectToPreparation(row, current, job, paramKey, leased);
            return;
          }
          // 协助调试通知与调试工单通知走同一卡片通道，仅标题和说明区分，按钮均跳转执行工单。
          const assist = job.kind === 'assist';
          const reassigned = job.kind === 'reassign';
          const result = await this.bot.associationCard(receiver, {
            config: { wide_screen_mode: true },
            header: { template: 'blue', title: { tag: 'plain_text', content: assist
              ? '交付工单：您有新的协助调试任务'
              : isConstructionTransfer
                ? '交付工单：施工任务已转派给您'
                : '交付工单：您有新的调试任务' } },
            elements: [
              { tag: 'div', text: { tag: 'plain_text', content: '工单号：' + row.ticketNo + '\n' + row.title + (assist
                ? '\n您已被指定为协助调试服务商，请查看执行工单。'
                : isConstructionTransfer
                  ? '\n施工任务已转派给您，请打开工单继续办理；已有施工资料和记录保留。'
                  : reassigned
                    ? '\n调试任务已转派给您，请打开工单办理。'
                    : row.currentNode === 'construction'
                      ? '\n施工任务已进入待施工，请查看调试准备资料；调试节点开放后可办理子系统关联。'
                      : !current.subsystemIds.length
                        ? '\n请进入调试任务，关联本项目子系统后继续调试。'
                        : '\n请进入执行工单，完成您负责的调试任务。') } },
              cardEntry('查看执行工单', isConstructionTransfer ? constructionExecutionUrl(row.id) : debugExecutionUrl(row.id)),
            ],
          }, this.uuid('debug-', job, paramKey), 'user_id');
          job.state = 'sent'; job.target = 'personal'; job.messageId = result.message_id; delete job.error;
        }
      }
    } catch (error) {
      job.state = 'failed'; job.attempts++;
      job.error = error instanceof Error ? error.message : '调试任务通知失败';
      job.nextAttemptAt = new Date(Date.now() + Math.min(600000, 30000 * 2 ** job.attempts)).toISOString();
    }
    const saved = await this.db.update(sysParam).set({ paramValue: JSON.stringify(job), updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, paramKey), eq(sysParam.paramValue, leased))).returning({ id: sysParam.id });
    if (saved.length && job.kind === 'assist-dispatch') {
      await this.db.insert(ticketLog).values({
        ticketId: job.ticketId, operator: job.operator, action: 'debugging_assist_dispatch_notification',
        content: job.state === 'sent' ? '已向施工组飞书群发送协助调试派单' :
          job.state === 'cancelled' ? '工单不再适用，协助调试派单已失效' : '协助调试群派单发送失败：' + job.error,
      });
    } else if (saved.length && job.kind === 'external-transfer') {
      await this.db.insert(ticketLog).values({
        ticketId: job.ticketId, operator: job.operator, action: 'debugging_external_transfer_notification',
        content: job.state === 'sent' ? '已向施工组飞书群发出外部调试转派待办' :
          job.state === 'cancelled' ? '工单已变更，外部调试转派待办已失效' : '外部调试转派待办发送失败：' + job.error,
      });
    } else if (saved.length && job.state !== 'cancelled') await this.db.insert(ticketLog).values({
      ticketId: job.ticketId, operator: job.operator, action: 'debug_task_notification',
      content: job.state === 'sent' ? (job.target === 'group'
        ? '选定' + (job.kind === 'construction-transfer' ? '施工' : '调试') + '服务人员档案缺少登录账号关联，已向服务商确认群发送身份核对提醒，未发送个人通知'
        : job.kind === 'assist' ? '已向协助调试服务商个人发送调试任务通知（含H5执行入口）'
        : job.kind === 'construction-transfer'
          ? '已向施工服务商个人发送施工任务转派通知（含H5执行入口）'
          : job.kind === 'debug-info'
            ? '已向调试准备填写目标发送补齐提醒（含关联页入口）'
          : job.kind === 'debug-briefing'
            ? '已向调试服务商个人发送补充调试交底资料提醒（含补充页入口）'
          : '已向调试服务商个人发送调试任务通知（含H5执行入口）')
        : '执行人员任务通知发送失败：' + job.error,
    });
  }
}
