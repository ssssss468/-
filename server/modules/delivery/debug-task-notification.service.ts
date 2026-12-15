import { Injectable, Inject, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { AuthNPaasService, DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { DeliveryBotService } from './delivery-bot.service';
import { staff, sysParam, ticket, ticketLog } from './legacy/database/schema';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';

const prefix = 'delivery-debug-notification:';
const key = (id: string, staffId: string) => prefix + id + ':' + (staffId || 'unassigned');
type Job = {
  ticketId: string; staffId: string; operator: string;
  /** 缺省为调试服务商任务通知；assist = 协助调试服务商通知（同一张卡片通道，仅文案不同）。 */
  kind?: 'assist';
  /** 补发序号：首次通知缺省（视为 0），转派通知每次补发加 1；参与消息 uuid 计算，保证补发卡片不被飞书按 uuid 去重吞掉。 */
  seq?: number;
  state: 'pending' | 'sending' | 'sent' | 'failed' | 'cancelled';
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
  async queueCurrent(id: string, operator: string) {
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!row || row.ticketType !== 'delivery' || !row.projectId || row.dispatchMode === 'none' ||
        !['construction','debugging'].includes(row.currentNode ?? '') || ['pending_dispatch','pending_project','completed', 'closed', 'cancelled'].includes(row.status)) return;
    await this.enqueue(this.db, id, readDeliveryFieldValues(row.deliveryFields).debugStaffId, operator);
    await this.deliver(id);
  }
  /** 转派通知补发（仅供调试转派通知入口调用，queueCurrent 的既有调用方不受影响）：
   * 当前调试服务商没有通知记录时按原逻辑排队；已有记录为 sent / cancelled 时按 seq+1 重新排队并发送；
   * pending / sending / failed 交给原有重试机制，不重复排队。 */
  async queueResend(id: string, operator: string): Promise<'queued' | 'resent' | 'skipped' | 'ineligible'> {
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!row || row.ticketType !== 'delivery' || !row.projectId || row.dispatchMode === 'none' ||
        !['construction','debugging'].includes(row.currentNode ?? '') || ['pending_dispatch','pending_project','completed', 'closed', 'cancelled'].includes(row.status)) return 'ineligible';
    const staffId = readDeliveryFieldValues(row.deliveryFields).debugStaffId, paramKey = key(id, staffId);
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
  /** 飞书按 uuid 对消息去重：首次通知（seq 缺省）的 uuid 与历史完全一致，补发（seq>0）把序号拼入计算，保证每次补发都是新消息。 */
  private uuid(prefix: string, job: Job, paramKey: string) {
    return prefix + createHash('sha256').update(job.seq ? paramKey + ':' + job.seq : paramKey).digest('hex').slice(0, 32);
  }
  private async send(paramKey: string, original: string) {
    const job = JSON.parse(original) as Job;
    if (['sent', 'cancelled'].includes(job.state) || job.attempts >= 5 ||
        (job.nextAttemptAt && Date.parse(job.nextAttemptAt) > Date.now())) return;
    const leased = JSON.stringify({ ...job, state: 'sending', nextAttemptAt: new Date(Date.now() + 120000).toISOString() });
    const claimed = await this.db.update(sysParam).set({ paramValue: leased, updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, paramKey), eq(sysParam.paramValue, original))).returning({ id: sysParam.id });
    if (!claimed.length) return;
    try {
      const [row] = await this.db.select().from(ticket).where(eq(ticket.id, job.ticketId));
      const current = readDeliveryFieldValues(row.deliveryFields);
      // 协助调试任务只认工单当前的协助调试服务商；改派后旧任务取消。
      if (!row || row.ticketType !== 'delivery' || !row.projectId ||
          row.dispatchMode === 'none' || !['construction','debugging'].includes(row.currentNode ?? '') ||
          ['pending_dispatch','pending_project','completed', 'closed', 'cancelled'].includes(row.status) ||
          (job.kind === 'assist' ? current.assistDebugStaffId : current.debugStaffId) !== job.staffId) {
        job.state = 'cancelled';
      } else {
        const [person] = await this.db.select().from(staff).where(eq(staff.id, job.staffId));
        if (!person || person.status !== 'active') {
          // 人员已停用/不存在：任务已失效，取消通知。
          job.state = 'cancelled';
        } else if (!person.platformUserId) {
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
              header: { template: 'blue', title: { tag: 'plain_text', content: '交付工单：调试任务待分配' } },
              elements: [
                { tag: 'div', text: { tag: 'plain_text', content: '工单号：' + row.ticketNo + '\n' + row.title + '\n调试服务商 ' + person.name + ' 暂未绑定飞书账号，请群内协助完成调试任务分配。' } },
                { tag: 'action', actions: [{ tag: 'button', type: 'primary', text: { tag: 'plain_text', content: '查看执行工单' }, url: 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/' + row.id + '?category=debugging&task=debugging' }] },
              ],
            },
            this.uuid('debug-group-', job, paramKey),
            'chat_id',
          );
          job.state = 'sent'; job.messageId = result.message_id; delete job.error;
        } else {
          const [receiver] = await this.auth.getBatchLarkUserIds([person.platformUserId]);
          if (!receiver) throw new Error('调试服务商飞书身份未匹配，通知待重试');
          // 协助调试通知与调试工单通知走同一卡片通道，仅标题和说明区分，按钮均跳转执行工单。
          const assist = job.kind === 'assist';
          const result = await this.bot.associationCard(receiver, {
            config: { wide_screen_mode: true },
            header: { template: 'blue', title: { tag: 'plain_text', content: assist ? '交付工单：您有新的协助调试任务' : '交付工单：您有新的调试任务' } },
            elements: [
              { tag: 'div', text: { tag: 'plain_text', content: '工单号：' + row.ticketNo + '\n' + row.title + (assist ? '\n您已被指定为协助调试服务商，请查看执行工单。' : row.currentNode === 'construction' ? '\n施工任务已进入待施工，请查看调试准备资料；调试节点开放后可办理子系统关联。' : !current.subsystemIds.length ? '\n请进入调试任务，关联本项目子系统后继续调试。' : '\n请进入执行工单，完成您负责的调试任务。') } },
              { tag: 'action', actions: [{ tag: 'button', type: 'primary', text: { tag: 'plain_text', content: '查看执行工单' }, url: 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/' + row.id + '?category=debugging&task=debugging' }] },
            ],
          }, this.uuid('debug-', job, paramKey), 'user_id');
          job.state = 'sent'; job.messageId = result.message_id; delete job.error;
        }
      }
    } catch (error) {
      job.state = 'failed'; job.attempts++;
      job.error = error instanceof Error ? error.message : '调试任务通知失败';
      job.nextAttemptAt = new Date(Date.now() + Math.min(600000, 30000 * 2 ** job.attempts)).toISOString();
    }
    await this.db.update(sysParam).set({ paramValue: JSON.stringify(job), updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, paramKey), eq(sysParam.paramValue, leased)));
    if (job.state !== 'cancelled') await this.db.insert(ticketLog).values({
      ticketId: job.ticketId, operator: job.operator, action: 'debug_task_notification',
      content: job.state === 'sent' ? (job.kind === 'assist' ? '已向协助调试服务商个人发送调试任务通知（含H5执行入口）' : '已向调试服务商个人发送调试任务通知（含H5执行入口）') : '调试任务个人通知发送失败：' + job.error,
    });
  }
}
