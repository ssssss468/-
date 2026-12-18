import { Injectable, Inject, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { AuthNPaasService, DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { DeliveryBotService } from './delivery-bot.service';
import { staff, sysParam, ticket, ticketLog } from './legacy/database/schema';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';

const prefix = 'delivery-construction-notification:';
const key = (id: string, staffId: string) => prefix + id + ':' + (staffId || 'unassigned');
type Job = {
  ticketId: string; staffId: string; operator: string;
  state: 'pending' | 'sending' | 'sent' | 'failed' | 'cancelled';
  attempts: number; nextAttemptAt?: string; messageId?: string; error?: string;
};

/**
 * 施工派单通知：服务商确认回填、进入待施工后触发。
 * 施工服务商本人已绑定飞书账号 → 推本人（含H5施工任务入口）；
 * 未绑定飞书账号 → 不推本人，改发服务商确认群留痕，由群内把任务链接转发给施工服务商。
 * 与 DebugTaskNotificationService 同为事务发件箱，历史工单不批量补发。
 */
@Injectable()
export class ConstructionTaskNotificationService implements OnModuleInit, OnModuleDestroy {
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
  async enqueue(tx: PostgresJsDatabase, ticketId: string, staffId: string, operator: string) {
    const job: Job = { ticketId, staffId, operator, state: 'pending', attempts: 0 };
    await tx.insert(sysParam).values({
      paramKey: key(ticketId, staffId), paramValue: JSON.stringify(job), createdBy: operator,
    }).onConflictDoNothing();
  }
  async queueCurrent(id: string, operator: string) {
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!row || row.ticketType !== 'delivery' || !row.projectId || row.dispatchMode === 'none' ||
        !['construction'].includes(row.currentNode ?? '') ||
        ['pending_dispatch','pending_project','completed', 'closed', 'cancelled'].includes(row.status)) return;
    await this.enqueue(this.db, id, readDeliveryFieldValues(row.deliveryFields).constructionStaffId, operator);
    await this.deliver(id);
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
  private async send(paramKey: string, original: string) {
    const job = JSON.parse(original) as Job;
    if (['sent', 'cancelled'].includes(job.state) || job.attempts >= 5 ||
        (job.nextAttemptAt && Date.parse(job.nextAttemptAt) > Date.now())) return;
    const leased = JSON.stringify({ ...job, state: 'sending', nextAttemptAt: new Date(Date.now() + 120000).toISOString() });
    const claimed = await this.db.update(sysParam).set({ paramValue: leased, updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, paramKey), eq(sysParam.paramValue, original))).returning({ id: sysParam.id });
    if (!claimed.length) return;
    let logContent = '';
    try {
      const [row] = await this.db.select().from(ticket).where(eq(ticket.id, job.ticketId));
      if (!row || row.ticketType !== 'delivery' || !row.projectId ||
          row.dispatchMode === 'none' || row.currentNode !== 'construction' ||
          ['pending_dispatch','pending_project','completed', 'closed', 'cancelled'].includes(row.status) ||
          readDeliveryFieldValues(row.deliveryFields).constructionStaffId !== job.staffId) {
        job.state = 'cancelled';
      } else {
        const [person] = await this.db.select().from(staff).where(eq(staff.id, job.staffId));
        if (!person || person.status !== 'active') {
          // 人员已停用/不存在：任务已失效，取消通知。
          job.state = 'cancelled';
        } else if (!person.platformUserId) {
          // 施工服务商暂无飞书账号：不推本人，发服务商确认群留痕，由群内转发任务链接。
          const [cfg] = await this.db
            .select()
            .from(sysParam)
            .where(eq(sysParam.paramKey, 'delivery-provider-group'));
          const chatId = cfg ? (JSON.parse(cfg.paramValue) as { chatId?: string }).chatId : '';
          if (!chatId) throw new Error('服务商确认群未配置，施工任务通知待重试');
          const result = await this.bot.associationCard(
            chatId,
            {
              config: { wide_screen_mode: true },
              header: { template: 'blue', title: { tag: 'plain_text', content: '交付工单：施工任务待分配' } },
              elements: [
                { tag: 'div', text: { tag: 'plain_text', content: '工单号：' + row.ticketNo + '\n' + row.title + '\n施工服务商 ' + person.name + ' 暂未绑定飞书账号，请群内协助把施工任务链接转发给施工服务商。' } },
                { tag: 'action', actions: [{ tag: 'button', type: 'primary', text: { tag: 'plain_text', content: '查看执行工单' }, url: 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/' + row.id + '?category=construction&task=signature' }] },
              ],
            },
            'construction-group-' + createHash('sha256').update(paramKey).digest('hex').slice(0, 32),
            'chat_id',
          );
          job.state = 'sent'; job.messageId = result.message_id; delete job.error;
          logContent = '施工服务商未绑定飞书账号，已向服务商确认群发送留痕卡片，请群内转发施工任务链接';
        } else {
          const [receiver] = await this.auth.getBatchLarkUserIds([person.platformUserId]);
          if (!receiver) throw new Error('施工服务商飞书身份未匹配，通知待重试');
          const result = await this.bot.associationCard(receiver, {
            config: { wide_screen_mode: true },
            header: { template: 'blue', title: { tag: 'plain_text', content: '交付工单：您有新的施工任务' } },
            elements: [
              { tag: 'div', text: { tag: 'plain_text', content: '工单号：' + row.ticketNo + '\n' + row.title + '\n项目已关联并确认服务商，施工任务已进入待施工，请查看并完成您负责的施工任务。' } },
              { tag: 'action', actions: [{ tag: 'button', type: 'primary', text: { tag: 'plain_text', content: '查看执行工单' }, url: 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/' + row.id + '?category=construction&task=signature' }] },
            ],
          }, 'construction-' + createHash('sha256').update(paramKey).digest('hex').slice(0, 32), 'user_id');
          job.state = 'sent'; job.messageId = result.message_id; delete job.error;
          logContent = '已向施工服务商个人发送施工任务通知（含H5执行入口）';
        }
      }
    } catch (error) {
      job.state = 'failed'; job.attempts++;
      job.error = error instanceof Error ? error.message : '施工任务通知失败';
      job.nextAttemptAt = new Date(Date.now() + Math.min(600000, 30000 * 2 ** job.attempts)).toISOString();
    }
    await this.db.update(sysParam).set({ paramValue: JSON.stringify(job), updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, paramKey), eq(sysParam.paramValue, leased)));
    if (job.state !== 'cancelled') await this.db.insert(ticketLog).values({
      ticketId: job.ticketId, operator: job.operator, action: 'construction_task_notification',
      content: logContent || (job.state === 'sent' ? '施工任务通知已发送' : '施工任务个人通知发送失败：' + job.error),
    });
  }
}
