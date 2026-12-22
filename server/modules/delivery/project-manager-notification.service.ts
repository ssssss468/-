import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AuthNPaasService, DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, sql } from 'drizzle-orm';
import { createHash, randomUUID } from 'node:crypto';
import { DeliveryBotService } from './delivery-bot.service';
import { staff, sysParam, ticket, ticketLog } from './legacy/database/schema';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import type { TicketRow } from './legacy/modules/ticket/ticket-support.service';

const prefix = 'delivery-project-manager-notice:';
const key = (id: string, revision: number, event: string) => `${prefix}${id}:${revision}:${event}`;
const baseUrl = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
type Job = {
  ticketId: string; title: string; ticketNo: string; event: string; content: string;
  operator: string; uuid: string; state: 'pending' | 'sending' | 'sent' | 'failed';
  attempts: number; nextAttemptAt?: string; error?: string;
};

@Injectable()
export class ProjectManagerNotificationService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly bot: DeliveryBotService,
    private readonly auth: AuthNPaasService,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.retryPending().catch(() => {}), 60000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }
  async progress(
    tx: PostgresJsDatabase,
    row: TicketRow,
    event: string,
    content: string,
    operator = row.updatedBy || row.createdBy || '',
  ) {
    const job: Job = {
      ticketId: row.id, title: row.title, ticketNo: row.ticketNo, event, content,
      operator, uuid: randomUUID(), state: 'pending', attempts: 0,
    };
    await tx.insert(sysParam).values({
      paramKey: key(row.id, row.deliveryRevision ?? 0, event),
      paramValue: JSON.stringify(job), createdBy: operator,
    }).onConflictDoNothing();
  }
  async deliver(id: string) {
    try { await this.deliverPending(id); } catch { /* Jobs remain durable and retryable. */ }
  }
  private async deliverPending(id: string) {
    const rows = await this.db.select().from(sysParam)
      .where(sql`${sysParam.paramKey} LIKE ${prefix + id + ':%'}`);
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
    } finally { this.running = false; }
  }
  private async send(paramKey: string, original: string) {
    const job = JSON.parse(original) as Job;
    if (job.state === 'sent' || job.attempts >= 5 ||
        (job.nextAttemptAt && Date.parse(job.nextAttemptAt) > Date.now())) return;
    const leased = JSON.stringify({ ...job, state: 'sending', nextAttemptAt: new Date(Date.now() + 120000).toISOString() });
    const claimed = await this.db.update(sysParam).set({ paramValue: leased, updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, paramKey), eq(sysParam.paramValue, original))).returning({ id: sysParam.id });
    if (!claimed.length) return;
    try {
      const [row] = await this.db.select().from(ticket).where(eq(ticket.id, job.ticketId));
      if (!row) throw new Error('工单不存在，项目负责人进度通知取消');
      if (['completed', 'closed', 'cancelled'].includes(row.status) && job.event !== 'construction-customer-confirmed') throw new Error('工单已结束，项目负责人进度通知取消');
      const managerId = readDeliveryFieldValues(row.deliveryFields).projectManagerStaffId;
      if (!managerId) throw new Error('项目负责人未填写，进度通知待重试');
      const [person] = await this.db.select().from(staff).where(eq(staff.id, managerId));
      if (!person || person.status !== 'active') throw new Error('项目负责人不存在或已停用，进度通知待重试');
      if (!person.platformUserId) throw new Error('项目负责人未绑定飞书账号，进度通知待重试');
      const [receiver] = await this.auth.getBatchLarkUserIds([person.platformUserId]);
      if (!receiver) throw new Error('项目负责人飞书身份未匹配，进度通知待重试');
      const uuid = 'pm-' + createHash('sha256').update(paramKey).digest('hex').slice(0, 32);
      await this.bot.associationCard(receiver, {
        header: { template: 'blue', title: { tag: 'plain_text', content: '交付工单：项目负责人进度通知' } },
        elements: [
          { tag: 'div', text: { tag: 'plain_text', content: `工单号：${job.ticketNo}\n${job.title}\n${job.content}` } },
          { tag: 'action', actions: [{ tag: 'button', type: 'primary', text: { tag: 'plain_text', content: '查看工单' }, url: `${baseUrl}/delivery/tickets/${job.ticketId}` }] },
        ],
      }, uuid, 'user_id');
      job.state = 'sent'; delete job.error;
    } catch (error) {
      job.state = 'failed'; job.attempts += 1;
      job.error = error instanceof Error ? error.message : '项目负责人进度通知发送失败';
      job.nextAttemptAt = new Date(Date.now() + Math.min(600000, 30000 * 2 ** job.attempts)).toISOString();
    }
    await this.db.update(sysParam).set({ paramValue: JSON.stringify(job), updatedAt: new Date() })
      .where(and(eq(sysParam.paramKey, paramKey), eq(sysParam.paramValue, leased)));
    await this.db.insert(ticketLog).values({
      ticketId: job.ticketId, action: 'project_manager_progress_notice', operator: job.operator,
      content: job.state === 'sent' ? `已向项目负责人推送进度：${job.content}` : `项目负责人进度通知发送失败：${job.error}`,
    });
  }
}
