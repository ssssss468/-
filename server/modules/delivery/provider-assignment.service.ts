import { providerAssignmentSchema } from '@shared/provider-assignment';
import { associationGroupConfigSchema } from '@shared/delivery-association';
import { DeliveryBotService } from './delivery-bot.service';
import { DebugTaskNotificationService } from './debug-task-notification.service';
import { DeliveryFieldsService } from './legacy/modules/ticket/delivery-fields.service';
import { DeliverySurveyApprovalService } from './survey-approval.service';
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
import { and, eq, sql, ilike, inArray } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { DeliveryBaseReader } from './base-reader.service';
import { text, ids } from '../service-center/base-value';
import {
  ticket,
  contract,
  sysParam,
  serviceProject,
  serviceProvider,
  ticketLog,
  staff,
} from './legacy/database/schema';
import {
  readDeliveryFieldValues,
  readContractDeliverySource,
} from '@shared/delivery-source/delivery-fields';
const CONFIG = 'delivery-provider-group',
  key = (id: string) => 'delivery-provider-assignment:' + id;
/** 与 directory.service 同算法：底表 record_id → 稳定 uuid（providers/staff 两类）。 */
const uuidKind = (kind: string, id: string) => {
  const h = createHash('sha256').update('delivery:' + kind + ':' + id).digest('hex');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-4' + h.slice(13, 16) + '-8' + h.slice(17, 20) + '-' + h.slice(20, 32);
};
const configSchema = z
  .object({
    userId: z.string().regex(/^\d+$/),
    name: z.string().trim().min(1).max(100),
    email: z.email(),
  })
  .strict();
const initial = {
  target: 'group' as const,
  chatId: 'oc_85611d96e77ec3739739fa503cdfa6ae',
  name: '艾服务｜施工调试服务商确认',
};
type Job = {
  attempts?: number;
  nextAttemptAt?: string;
  target?: 'group';
  chatId?: string;
  userId?: string;
  name: string;
  email?: string;
  completionCard?: 'sent' | 'failed';
  state: 'pending' | 'complete';
  card: 'pending' | 'sending' | 'sent' | 'failed';
  messageId?: string;
  cardError?: string;
  projectRecordId?: string;
  constructionStaffId?: string;
  debugStaffId?: string;
  completedAt?: string;
  completedBy?: string;
};
const baseUrl = 'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj';
@Injectable()
export class ProviderAssignmentService implements OnModuleInit, OnModuleDestroy {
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
          sql`${ticket.status}='pending_dispatch' AND ${ticket.needConstruction}=true AND ${ticket.projectId} IS NOT NULL AND EXISTS(SELECT 1 FROM ${sysParam} association WHERE association.param_key=${'delivery-project-association:'} || ${ticket.id}::text AND association.param_value::jsonb->>'state'='complete') AND NOT EXISTS(SELECT 1 FROM ${sysParam} WHERE ${sysParam.paramKey}=${'delivery-provider-assignment:'} || ${ticket.id}::text)`,
        )
        .limit(10);
      for (const row of missing) if (row.createdBy) await this.queue(row.id, row.createdBy);
      const rows = await this.db
        .select()
        .from(sysParam)
        .where(
          sql`${sysParam.paramKey} LIKE ${'delivery-provider-assignment:%'} AND ((${sysParam.paramValue}::jsonb->>'state'='pending' AND ${sysParam.paramValue}::jsonb->>'card'<>'sent') OR (${sysParam.paramValue}::jsonb->>'state'='complete' AND COALESCE(${sysParam.paramValue}::jsonb->>'completionCard','')<>'sent' AND ${sysParam.paramValue}::jsonb->>'messageId' IS NOT NULL))`,
        )
        .limit(100);
      for (const row of rows) {
        const job = JSON.parse(row.paramValue) as Job;
        if (job.target === 'group' && c.target !== 'group') continue;
        if (job.state === 'complete') {
          if (job.completionCard !== 'sent') await this.refreshCard(row.paramKey.slice(29));
        } else if (
          job.card !== 'sent' &&
          (job.attempts ?? 0) < 5 &&
          (!job.nextAttemptAt || Date.parse(job.nextAttemptAt) < Date.now())
        )
          await this.notify(row.paramKey.slice(29), row.createdBy || '');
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
    private readonly fields: DeliveryFieldsService,
    private readonly debugNotifications: DebugTaskNotificationService,
    private readonly surveyApprovals: DeliverySurveyApprovalService,
  ) {}
  async config() {
    const [r] = await this.db.select().from(sysParam).where(eq(sysParam.paramKey, CONFIG));
    const value = r ? JSON.parse(r.paramValue) : initial;
    return value.target === 'group' ? value : configSchema.parse(value);
  }
  async setConfig(input: unknown, userId: string) {
    const value = configSchema.safeParse(input);
    if (!value.success)
      throw new BadRequestException('请填写指定办理人的姓名、妙搭用户ID和飞书邮箱');
    await this.db
      .insert(sysParam)
      .values({ paramKey: CONFIG, paramValue: JSON.stringify(value.data), createdBy: userId })
      .onConflictDoUpdate({
        target: sysParam.paramKey,
        set: { paramValue: JSON.stringify(value.data), updatedBy: userId, updatedAt: new Date() },
      });
    return value.data;
  }
  async queue(id: string, operator: string) {
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (
      !row ||
      !row.needConstruction ||
      !row.projectId ||
      row.currentNode !== 'construction' ||
      row.status !== 'pending_dispatch'
    )
      return { queued: false };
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
    if (!r) throw new BadRequestException('本工单没有服务商确认任务');
    return JSON.parse(r.paramValue) as Job;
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
    const [project] = r?.projectId
      ? await this.db
          .select({ name: serviceProject.name })
          .from(serviceProject)
          .where(eq(serviceProject.id, r.projectId))
      : [];
    const values = readDeliveryFieldValues(r?.deliveryFields);
    const personIds = [
      ...new Set([values.constructionStaffId, values.debugStaffId].filter(Boolean)),
    ];
    const selectedStaff = personIds.length
      ? await this.db
          .select({ id: staff.id, name: staff.name })
          .from(staff)
          .where(inArray(staff.id, personIds))
      : [];
    return {
      selectedStaff,
      job,
      contractNo: c?.docNo,
      contractName: c?.title,
      ticketNo: r?.ticketNo,
      revision: r?.deliveryRevision,
      projectId: r?.projectId,
      projectName: project?.name,
      needsDebug: r?.dispatchMode !== 'none',
      constructionStaffId: readDeliveryFieldValues(r?.deliveryFields).constructionStaffId,
      debugStaffId: readDeliveryFieldValues(r?.deliveryFields).debugStaffId,
      constructionChecklistUrl: readDeliveryFieldValues(r?.deliveryFields).constructionChecklistUrl,
      constructionProjectList: readDeliveryFieldValues(r?.deliveryFields).constructionProjectList,
      debugProjectList: readDeliveryFieldValues(r?.deliveryFields).debugProjectList,
      canRetry: roles.includes('aiservice_admin'),
      canComplete: job.state === 'pending' && (await this.member(job, user)),
    };
  }
  async details(id: string, user: string, roles: string[]) {
    const assignment = await this.get(id, user, roles);
    const document = await this.fields.get(id);
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    const sales = document.source.salesUserId
      ? await this.db.select({ name: staff.name }).from(staff)
          .where(eq(staff.platformUserId, document.source.salesUserId)).limit(1)
      : [];
    const salesName = sales[0]?.name ?? document.source.salesName ?? null;
    const surveyApprovals = row.contractId ? await this.surveyApprovals.forContract(row.contractId) : undefined;
    return { document, surveyApprovals, people: assignment.selectedStaff, salesName,
      ticketNo: assignment.ticketNo, contractName: assignment.contractName ?? null,
      title: row.title, createdAt: row.createdAt.toISOString() };
  }
  async people(id: string, user: string, roles: string[], keyword: string, page = 1) {
    await this.get(id, user, roles);
    if (keyword.length > 100 || !Number.isInteger(page) || page < 1)
      throw new BadRequestException('搜索参数不正确');
    const rows = await this.db
      .select({ id: staff.id, name: staff.name })
      .from(staff)
      .where(
        and(
          eq(staff.status, 'active'),
          keyword
            ? ilike(staff.name, '%' + keyword.trim().replace(/[\\%_]/g, '\\$&') + '%')
            : undefined,
        ),
      )
      .orderBy(staff.name, staff.id)
      .limit(31)
      .offset((page - 1) * 30);
    return { items: rows.slice(0, 30), hasMore: rows.length > 30 };
  }
  /** 服务商下拉（第一级）：底表 A1 服务商档案（准入通过且仍在合作）。 */
  async providerOptions(id: string, user: string, roles: string[]) {
    await this.get(id, user, roles);
    const data = await this.base.search(
      'providerArchive',
      ['服务商名称', '准入状态', '是否仍在合作'],
      undefined,
      undefined,
      500,
    );
    const seen = new Map<string, { id: string; name: string }>();
    for (const row of data.items ?? []) {
      const name = text(row.fields['服务商名称']).trim();
      const admit = text(row.fields['准入状态']).trim();
      const coop = text(row.fields['是否仍在合作']).trim();
      if (!name || admit !== '通过' || coop === '否') continue;
      const key = text(row.fields['服务商ID']).trim() || row.record_id || '';
      if (!key || seen.has(key)) continue;
      seen.set(key, { id: uuidKind('providers', key), name });
    }
    const items = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    return { items };
  }
  /** 某服务商下的联系人姓名（第二级）：底表 A5 服务商联系人（角色状态启用）。 */
  async providerStaffOptions(id: string, providerId: string, user: string, roles: string[]) {
    await this.get(id, user, roles);
    if (!providerId) return { items: [] };
    const data = await this.base.search(
      'providerContacts',
      ['姓名', '服务商ID', '角色状态'],
      undefined,
      undefined,
      500,
    );
    const seen = new Map<string, { id: string; name: string }>();
    for (const row of data.items ?? []) {
      const name = text(row.fields['姓名']).trim();
      const status = text(row.fields['角色状态']).trim();
      const provKey = text(row.fields['服务商ID']).trim();
      if (!name || status !== '启用') continue;
      // 前端传回的是 providers 派生 id，需要按底表服务商ID匹配；兼容本地 uuid 直接传 record 派生 id 的场景
      const matches = provKey === providerId || uuidKind('providers', provKey) === providerId;
      if (!matches) continue;
      const key = row.record_id || '';
      if (!key || seen.has(key)) continue;
      seen.set(key, { id: uuidKind('staff', key), name });
    }
    const items = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
    return { items };
  }
  /** 施工项目清单/调试项目清单下拉选项：施工管理后台底表（暂 A3 能力标签，正式表创建后只换坐标配置）。 */
  async projectListOptions(id: string, user: string, roles: string[]) {
    await this.get(id, user, roles);
    const data = await this.base.search('projectLists', ['能力标签']);
    const seen = new Set<string>();
    const items: { id: string; name: string }[] = [];
    for (const row of data.items ?? []) {
      // 单选底表可能返回字符串或多选数组，两种形态都兼容。
      const raw = row.fields['能力标签'];
      const names = Array.isArray(raw) ? raw.map((v) => text(v)) : text(raw) ? [text(raw)] : [];
      for (const name of names) {
        const value = name.trim();
        if (!value || seen.has(value)) continue;
        seen.add(value);
        items.push({ id: value, name: value });
      }
    }
    return { items: items.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN')) };
  }

  async notify(id: string, operator: string) {
    const job = await this.job(id),
      originalValue = JSON.stringify(job);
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
    if (!row || row.status !== 'pending_dispatch')
      throw new BadRequestException('当前不能确认服务商');
    try {
      if (job.target === 'group' && !job.chatId)
        throw new BadRequestException('请先配置机器人接收群');
      const data = await this.bot.associationCard(
        job.target === 'group' ? job.chatId || '' : job.email || '',
        {
          config: { wide_screen_mode: true },
          header: {
            template: 'blue',
            title: { tag: 'plain_text', content: '交付工单：请确认施工及调试服务商' },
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
                  '\n请填写施工服务商；需调试时同时填写调试服务商。提交后回填原工单。',
              },
            },
            {
              tag: 'action',
              actions: [
                {
                  tag: 'button',
                  type: 'primary',
                  text: { tag: 'plain_text', content: '填写服务商' },
                  url: baseUrl + '/delivery/provider-assignment/' + id,
                },
              ],
            },
          ],
        },
        'provider-' + id,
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
      action: 'provider_assignment_card',
      content:
        job.card === 'sent'
          ? '已推送服务商确认飞书卡片到' + job.name
          : '服务商确认卡片发送失败，请检查飞书消息权限后重试',
      operator,
    });
    return job;
  }
  async complete(id: string, input: unknown, user: string) {
    const parsed = providerAssignmentSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '请填写服务商');
    const body = parsed.data;
    const job = await this.job(id);
    if (!(await this.member(job, user))) throw new ForbiddenException('仅服务商确认群成员可提交');
    if (job.state === 'complete') {
      if (
        job.constructionStaffId !== body.constructionStaffId ||
        job.debugStaffId !== body.debugStaffId
      )
        throw new ConflictException('本工单已确认其他服务商');
      await this.refreshCard(id);
      await this.debugNotifications.deliver(id);
      return { success: true };
    }
    await this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(ticket).where(eq(ticket.id, id)).for('update');
      if (
        !row ||
        row.ticketType !== 'delivery' ||
        !row.needConstruction ||
        !row.projectId ||
        row.currentNode !== 'construction' ||
        row.status !== 'pending_dispatch' ||
        row.deliveryRevision !== body.revision
      )
        throw new ConflictException('工单已更新或开始执行，请刷新后重试');
      const needsDebug = row.dispatchMode !== 'none';
      if (!needsDebug && body.debugStaffId)
        throw new BadRequestException('无需调试的工单不填写调试服务商');
      // 项目清单选项与施工管理后台底表实时比对，防止前端绕过校验提交脏值。
      const listOptions = await this.projectListOptions(id, user, []);
      const validList = new Set(listOptions.items.map((o) => o.name));
      if (!validList.has(body.constructionProjectList))
        throw new BadRequestException('施工项目清单选项无效，请重新选择');
      if (needsDebug && body.debugStaffId && !body.debugProjectList)
        throw new BadRequestException('请选择调试项目清单');
      if (body.debugProjectList && (!needsDebug || !body.debugStaffId))
        throw new BadRequestException('未填写调试服务商时不填写调试项目清单');
      if (body.debugProjectList && !validList.has(body.debugProjectList))
        throw new BadRequestException('调试项目清单选项无效，请重新选择');
      const selected = [...new Set([body.constructionStaffId, body.debugStaffId].filter(Boolean))];
      // 人员可来自底表 A5（派生 id），本地 staff 表没有的自动落库（无飞书账号也允许，
      // 调试个人通知对无账号人员跳过）；只拦本地存在但已停用的。
      const local = await tx
        .select({
          id: staff.id,
          name: staff.name,
          status: staff.status,
        })
        .from(staff)
        .where(inArray(staff.id, selected));
      const localById = new Map(local.map((p) => [p.id, p]));
      const missing = selected.filter((sid) => !localById.has(sid));
      const people = [
        ...local.map((p) => ({ id: p.id, name: p.name })),
        ...missing.map((sid) => ({ id: sid, name: '' })),
      ];
      if (missing.length) {
        const archive = await this.base.search(
          'providerContacts',
          ['姓名', '服务商ID'],
          undefined,
          undefined,
          500,
        );
        const byDerivedId = new Map<string, { name: string; providerKey: string }>();
        for (const r of archive.items ?? []) {
          const name = text(r.fields['姓名']).trim();
          const rid = r.record_id || '';
          if (!name || !rid) continue;
          byDerivedId.set(uuidKind('staff', rid), { name, providerKey: text(r.fields['服务商ID']).trim() });
        }
        // 服务商档案也一并落库，保证 staff.providerId 外键语义完整
        const providerNames = new Map<string, string>();
        const providerRows = await this.base.search(
          'providerArchive',
          ['服务商名称', '服务商ID'],
          undefined,
          undefined,
          500,
        );
        for (const r of providerRows.items ?? []) {
          const pKey = text(r.fields['服务商ID']).trim() || r.record_id || '';
          const pName = text(r.fields['服务商名称']).trim();
          if (pKey && pName && !providerNames.has(pKey)) providerNames.set(pKey, pName);
        }
        for (const sid of missing) {
          const meta = byDerivedId.get(sid);
          if (!meta)
            throw new BadRequestException('所选人员不在服务商联系人底表中，请重新选择');
          const [providerId, providerName] = (() => {
            const pKey = meta.providerKey;
            if (!pKey) return [null as string | null, null as string | null];
            const pid = uuidKind('providers', pKey);
            return [pid, providerNames.get(pKey) ?? null];
          })();
          if (providerId && providerName)
            await tx
              .insert(serviceProvider)
              .values({
                id: providerId,
                providerNo: 'BASE-' + meta.providerKey,
                name: providerName,
                providerType: 'external',
              })
              .onConflictDoNothing();
          await tx
            .insert(staff)
            .values({
              id: sid,
              staffNo: 'BASE-' + sid.slice(0, 8),
              name: meta.name,
              phone: '-',
              staffType: 'provider_engineer',
              providerId,
              status: 'active',
            })
            .onConflictDoNothing();
          localById.set(sid, { id: sid, name: meta.name, status: 'active' });
        }
      }
      const inactive = selected.filter(
        (sid) => localById.get(sid)?.status && localById.get(sid)!.status !== 'active',
      );
      if (inactive.length)
        throw new BadRequestException('所选执行人员已停用，请重新选择');
      const selectedNames = selected.map(
        (sid) => localById.get(sid)?.name || '',
      );
      const values = {
        ...readDeliveryFieldValues(row.deliveryFields),
        constructionStaffId: body.constructionStaffId,
        debugStaffId: body.debugStaffId,
        constructionChecklistUrl: body.constructionChecklistUrl,
        constructionProjectList: body.constructionProjectList,
        debugProjectList: needsDebug && body.debugStaffId ? body.debugProjectList : '',
      };
      await tx
        .update(ticket)
        .set({
          deliveryFields: values,
          deliveryRevision: body.revision + 1,
          handlerStaffId: body.constructionStaffId,
          status: 'pending_construction',
          updatedBy: user,
          updatedAt: new Date(),
        })
        .where(eq(ticket.id, id));
      const [fresh] = await tx
        .select()
        .from(sysParam)
        .where(eq(sysParam.paramKey, key(id)))
        .for('update');
      const latest = JSON.parse(fresh.paramValue) as Job;
      await tx
        .update(sysParam)
        .set({
          paramValue: JSON.stringify({
            ...latest,
            state: 'complete',
            constructionStaffId: body.constructionStaffId,
            debugStaffId: body.debugStaffId,
            completedBy: user,
            completedAt: new Date().toISOString(),
          }),
          updatedBy: user,
          updatedAt: new Date(),
        })
        .where(eq(sysParam.paramKey, key(id)));
      if (needsDebug && body.debugStaffId)
        await this.debugNotifications.enqueue(tx, id, body.debugStaffId, user);
      await tx
        .insert(ticketLog)
        .values({
          ticketId: id,
          action: 'provider_assignment_completed',
          content:
            '服务商确认已回填工单：施工服务商 ' +
            selectedNames[selected.indexOf(body.constructionStaffId)] +
            (needsDebug && body.debugStaffId
              ? '；调试服务商 ' + selectedNames[selected.indexOf(body.debugStaffId)]
              : needsDebug
                ? '；调试服务商待定'
                : '；无需调试') +
            '；施工清单已登记' +
            '；施工项目清单 ' + body.constructionProjectList +
            (needsDebug && body.debugStaffId && body.debugProjectList
              ? '；调试项目清单 ' + body.debugProjectList
              : '') +
            '；施工节点进入待施工',
          operator: user,
        });
    });
    await this.debugNotifications.deliver(id);
    await this.refreshCard(id);
    return { success: true };
  }
  async refreshCard(id: string) {
    const job = await this.job(id);
    if (job.state !== 'complete' || !job.messageId || job.completionCard === 'sent') return;
    try {
      await this.bot.updateCard(job.messageId, {
        header: {
          template: 'green',
          title: { tag: 'plain_text', content: '交付工单：服务商已确认' },
        },
        elements: [
          {
            tag: 'div',
            text: {
              tag: 'plain_text',
              content:
                '施工服务商及适用的调试服务商已回填，施工节点待施工。办理时间：' + job.completedAt,
            },
          },
          {
            tag: 'action',
            actions: [
              {
                tag: 'button',
                text: { tag: 'plain_text', content: '查看工单' },
                url: baseUrl + '/delivery/tickets/' + id,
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
