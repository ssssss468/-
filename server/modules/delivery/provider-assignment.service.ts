import { briefingFilesFor, type BriefingPurpose } from './briefing-files.config';
import { providerAssignmentSchema, type ProviderAssignmentRequest } from '@shared/provider-assignment';
import { associationGroupConfigSchema } from '@shared/delivery-association';
import { DeliveryBotService } from './delivery-bot.service';
import { DebugTaskNotificationService } from './debug-task-notification.service';
import { ConstructionTaskNotificationService } from './construction-task-notification.service';
import { DEFAULT_PROVIDER_ASSIGNMENT_GROUP, PROVIDER_ASSIGNMENT_CONFIG } from './provider-assignment-group';
import { ProjectManagerNotificationService } from './project-manager-notification.service';
import {
  SEARCH_PAGE_SIZE,
  boundedFuzzySearch,
  normalizeKeyword,
  normalizePage,
} from './provider-search';
import { DeliveryFieldsService } from './legacy/modules/ticket/delivery-fields.service';
import { DeliverySurveyApprovalService } from './survey-approval.service';
import { buildTicketAudit, buildTransitionChanges, type TicketAuditChange } from '@shared/delivery-source/ticket-audit';
import {
  Injectable,
  Inject,
  OnModuleInit,
  OnModuleDestroy,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  AuthNPaasService,
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, sql, ilike, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { DeliveryBaseReader } from './base-reader.service';
import { ProviderContactDirectoryService, type ProviderContactCandidate } from './provider-contact-directory.service';
import { DeliveryDirectoryService } from './directory.service';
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
  resolveConstructionBriefingFiles,
  resolveDebugBriefingFiles,
} from '@shared/delivery-source/delivery-fields';
const CONFIG = PROVIDER_ASSIGNMENT_CONFIG,
  key = (id: string) => 'delivery-provider-assignment:' + id;
const configSchema = z
  .object({
    userId: z.string().regex(/^\d+$/),
    name: z.string().trim().min(1).max(100),
    email: z.email(),
  })
  .strict();
const initial = DEFAULT_PROVIDER_ASSIGNMENT_GROUP;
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
          sql`${ticket.status}='pending_dispatch' AND ${ticket.needConstruction}=true AND NOT EXISTS(SELECT 1 FROM ${sysParam} WHERE ${sysParam.paramKey}=${'delivery-provider-assignment:'} || ${ticket.id}::text)`,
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
    private readonly constructionNotifications: ConstructionTaskNotificationService,
    private readonly managerNotifications: ProjectManagerNotificationService,
    private readonly surveyApprovals: DeliverySurveyApprovalService,
    private readonly directory: DeliveryDirectoryService,
    private readonly contacts: ProviderContactDirectoryService,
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
          .select({
            id: staff.id,
            name: staff.name,
            staffType: staff.staffType,
            providerId: staff.providerId,
            providerName: serviceProvider.name,
          })
          .from(staff)
          .leftJoin(serviceProvider, eq(serviceProvider.id, staff.providerId))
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
      needConstruction: r?.needConstruction ?? null,
      needsDebug: r?.dispatchMode !== 'none',
      constructionStaffId: values.constructionStaffId,
      debugStaffId: values.debugStaffId,
      debugExternal: selectedStaff.some(person => person.id === values.debugStaffId && person.staffType === 'provider_engineer'),
      constructionChecklistUrl: values.constructionChecklistUrl,
      constructionProjectListUrl: values.constructionProjectListUrl,
      constructionProjectList: values.constructionProjectList,
      constructionProjectLists: resolveConstructionBriefingFiles(values).map((file) => {
        const option = this.briefingFiles('construction').find((item) => item.name === file.name);
        return { id: option?.id ?? file.name, name: file.name, url: file.url };
      }),
      debugProjectListUrl: values.debugProjectListUrl,
      debugProjectList: values.debugProjectList,
      debugProjectLists: resolveDebugBriefingFiles(values).map((file) => {
        const option = this.briefingFiles('debugging').find((item) => item.name === file.name);
        return { id: option?.id ?? file.name, name: file.name, url: file.url };
      }),
      canRetry: roles.includes('aiservice_admin'),
      canComplete: job.state === 'pending' &&
        (await this.member(job, user) || roles.some((r) => ['aiservice_admin', 'delivery_manager'].includes(r))),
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
  /** 服务商下拉（第一级）：底表 A1 服务商档案（准入状态=通过）。2026-12-15 起不再依赖「是否仍在合作」字段：底表已删除该列，改为仅按准入状态过滤（选项只含 待审批/通过/待提交）。 */
  async providerOptions(id: string, user: string, roles: string[]) {
    await this.get(id, user, roles);
    return this.providerOptionsPage(id, user, roles, '');
  }

  async providerOptionsPage(id: string, user: string, roles: string[], keyword: string, page = 1, pageSize?: number) {
    await this.allow(await this.job(id), user, roles);
    let search: string;
    let pageNumber: number;
    try {
      search = normalizeKeyword(keyword);
      pageNumber = normalizePage(page);
    } catch {
      throw new BadRequestException('搜索参数不正确');
    }
    const limit = this.optionPageSize(pageSize);
    const providers = (await this.contacts.approvedProviderArchive())
      .map(({ id, name }) => ({ id, name }))
      .sort((left, right) => left.name.localeCompare(right.name, 'zh-Hans-CN'));
    return boundedFuzzySearch(providers, search, option => option.name, pageNumber, limit);
  }

  private optionPageSize(pageSize?: number) {
    if (pageSize === undefined) return SEARCH_PAGE_SIZE;
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 200)
      throw new BadRequestException('搜索参数不正确');
    return pageSize;
  }
  /** 与施工/调试转派共用的 Base 服务商联系人校验入口（ProviderContactDirectoryService）。 */
  eligibleExternalStaff(providerId?: string) {
    return this.contacts.eligibleExternalStaff(providerId);
  }
  resolveExternalStaff(id: string, candidates?: ProviderContactCandidate[], providerId?: string) {
    return this.contacts.resolveExternalStaff(id, candidates, providerId);
  }
  materializeExternalStaff(person: ProviderContactCandidate, database?: PostgresJsDatabase) {
    return this.contacts.materializeExternalStaff(person, database);
  }
  /** 某服务商下的联系人姓名（第二级）：底表 A5 服务商联系人（角色状态启用）。 */
  async providerStaffOptions(id: string, providerId: string, user: string, roles: string[]) {
    await this.get(id, user, roles);
    return this.providerStaffOptionsPage(id, providerId, user, roles, '');
  }

  async providerStaffOptionsPage(
    id: string,
    providerId: string,
    user: string,
    roles: string[],
    keyword: string,
    page = 1,
    pageSize?: number,
  ) {
    await this.allow(await this.job(id), user, roles);
    let search: string;
    let pageNumber: number;
    try {
      search = normalizeKeyword(keyword);
      pageNumber = normalizePage(page);
    } catch {
      throw new BadRequestException('搜索参数不正确');
    }
    const limit = this.optionPageSize(pageSize);
    if (!providerId) return { items: [], hasMore: false };
    const people = (await this.eligibleExternalStaff(providerId))
      .map(({ id, name, phone, unavailableReason }) => ({
        id, name, ...(phone && /^[+\d][\d\s-]{4,}$/.test(phone) ? { phone } : {}),
        ...(unavailableReason ? { unavailableReason } : {}),
      }))
      .sort((left, right) => left.name.localeCompare(right.name, 'zh-Hans-CN'));
    return boundedFuzzySearch(people, search, option => `${option.name} ${option.phone ?? ''}`, pageNumber, limit);
  }
  async projectListOptions(id: string, user: string, roles: string[], purpose: BriefingPurpose) {
    await this.allow(await this.job(id), user, roles);
    return { items: this.briefingFiles(purpose) };
  }

  private briefingFiles(purpose: BriefingPurpose) {
    return briefingFilesFor(purpose);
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
            title: { tag: 'plain_text', content: '交付工单：请确认施工服务商' },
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
                  '\n请填写施工服务商、施工人员及施工资料。提交后回填原工单。',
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
  async complete(id: string, input: unknown, user: string, roles: string[] = []) {
    const parsed = providerAssignmentSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '请填写服务商');
    const body = parsed.data;
    const job = await this.job(id);
    if (!(await this.member(job, user)) && !roles.some((r) => ['aiservice_admin', 'delivery_manager'].includes(r)))
      throw new ForbiddenException('仅服务商确认群成员可提交');
    if (job.state === 'complete') {
      if (
        job.constructionStaffId !== body.constructionStaffId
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
        row.currentNode !== 'construction' ||
        row.status !== 'pending_dispatch' ||
        row.deliveryRevision !== body.revision
      )
        throw new ConflictException('工单已更新或开始执行，请刷新后重试');
      const applied = await this.prepareAssignment(tx, row, body, 'pending_construction', user);
      const confirmTransition = applied.transition;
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
            completedBy: user,
            completedAt: new Date().toISOString(),
          }),
          updatedBy: user,
          updatedAt: new Date(),
        })
        .where(eq(sysParam.paramKey, key(id)));
      if (applied.oldDebugStaffId && applied.oldDebugStaffId !== applied.debugStaffId)
        await this.debugNotifications.cancelForStaff(tx, id, applied.oldDebugStaffId, user);
      if (row.dispatchMode !== 'none' && applied.debugStaffId)
        await this.debugNotifications.enqueue(tx, id, applied.debugStaffId, user);
      if (row.dispatchMode !== 'none' && applied.debugStaffId && !body.debugStaffId)
        await this.debugNotifications.enqueueBriefing(tx, id, applied.debugStaffId, user, body.revision + 1);
      await this.constructionNotifications.enqueue(tx, id, applied.constructionStaffId, user);
      await this.managerNotifications.progress(tx, row, 'provider-assignment-completed',
        row.dispatchMode !== 'none' && applied.debugStaffId
          ? `施工派单完成，调试任务已分配给：${applied.debugStaffId}。`
          : '施工派单完成，施工路线进入待施工。', user);
      const completedText =
        '服务商确认已回填工单：施工服务商 ' +
        applied.constructionStaffName +
        '；施工清单已登记' +
        '；施工交底资料 ' + applied.constructionBriefings.map((file) => file.name).join('、') +
        '；调试交底资料 ' + applied.debugBriefings.map((file) => file.name).join('、') +
        '；施工节点进入待施工';
      await tx
        .insert(ticketLog)
        .values({
          ticketId: id,
          action: 'provider_assignment_completed',
          content: confirmTransition.length ? buildTicketAudit(completedText, confirmTransition) : completedText,
          operator: user,
        });
    });
    await this.debugNotifications.deliver(id);
    await this.constructionNotifications.deliver(id);
    await this.managerNotifications.deliver(id);
    await this.refreshCard(id);
    return { success: true };
  }
  private async prepareAssignment(
    tx: PostgresJsDatabase,
    row: typeof ticket.$inferSelect,
    body: ProviderAssignmentRequest,
    nextStatus: string,
    user: string,
  ) {
    const briefingKeys = body.constructionProjectListIds?.length
      ? body.constructionProjectListIds
      : [body.constructionProjectList ?? ''];
    const constructionBriefings = Array.from(new Set(briefingKeys)).map((briefingKey) => {
      const file = this.briefingFiles('construction').find(
        (item) => item.id === briefingKey || item.name === briefingKey,
      );
      if (!file) throw new BadRequestException('施工交底资料选项无效，请重新选择');
      return { name: file.name, url: file.url };
    });
    if (body.debugProviderId && !body.debugStaffId)
      throw new BadRequestException('请选择外派调试人员');
    if (body.debugStaffId && !body.debugProviderId)
      throw new BadRequestException('请选择外派调试服务商');
    const candidates = await this.contacts.eligibleExternalStaff();
    const resolved = new Map<string, ProviderContactCandidate>();
    resolved.set(body.constructionStaffId, await this.contacts.resolveExternalStaff(
      body.constructionStaffId,
      candidates,
      body.constructionProviderId,
    ));
    if (body.debugStaffId)
      resolved.set(body.debugStaffId, await this.contacts.resolveExternalStaff(
        body.debugStaffId,
        candidates,
        body.debugProviderId,
      ));
    for (const person of new Map([...resolved.values()].map(person => [person.id, person])).values())
      await this.contacts.materializeExternalStaff(person, tx);
    const constructionStaffId = resolved.get(body.constructionStaffId)!.id;
    const constructionStaffName = resolved.get(body.constructionStaffId)!.name;
    const existingValues = readDeliveryFieldValues(row.deliveryFields);
    const debugStaffId = body.debugStaffId
      ? resolved.get(body.debugStaffId)!.id
      : existingValues.projectManagerStaffId;
    if (row.dispatchMode !== 'none' && !debugStaffId)
      throw new BadRequestException('本工单没有项目负责人，不能分配调试任务');
    const debugBriefingKeys = body.debugProjectListIds ?? [];
    if (body.debugStaffId && debugBriefingKeys.length === 0)
      throw new BadRequestException('请选择调试交底资料');
    const debugBriefings = body.debugStaffId
      ? Array.from(new Set(debugBriefingKeys)).map((briefingKey) => {
          const file = this.briefingFiles('debugging').find(
            (item) => item.id === briefingKey || item.name === briefingKey,
          );
          if (!file) throw new BadRequestException('调试交底资料选项无效，请重新选择');
          return { name: file.name, url: file.url };
        })
      : [];
    const oldDebugStaffId = existingValues.debugStaffId;
    const values = {
      ...existingValues,
      constructionStaffId,
      debugStaffId,
      debugProjectLists: debugBriefings,
      debugProjectList: debugBriefings.map((file) => file.name).join('、').slice(0, 200),
      debugProjectListUrl: debugBriefings.length === 1 ? debugBriefings[0].url : '',
      constructionChecklistUrl: body.constructionChecklistUrl,
      constructionProjectLists: constructionBriefings,
      constructionProjectList: constructionBriefings.map((file) => file.name).join('、').slice(0, 200),
      constructionProjectListUrl: constructionBriefings.length === 1 ? constructionBriefings[0].url : '',
    };
    await tx
      .update(ticket)
      .set({
        deliveryFields: values,
        deliveryRevision: body.revision + 1,
        handlerStaffId: constructionStaffId,
        status: nextStatus,
        updatedBy: user,
        updatedAt: new Date(),
      })
      .where(eq(ticket.id, row.id));
    return {
      constructionStaffId,
      constructionStaffName,
      debugStaffId,
      oldDebugStaffId,
      constructionBriefings,
      debugBriefings,
      transition: buildTransitionChanges(row, { status: nextStatus }, 'delivery'),
    };
  }
  async assignFromBackend(id: string, input: unknown, user: string, roles: string[] = []) {
    const parsed = providerAssignmentSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '请填写服务商');
    const body = parsed.data;
    const allowedStatuses = [
      'pending_dispatch',
      'pending_construction',
      'pending_accept',
      'accepted',
      'appointed',
      'in_progress',
    ];
    const [before] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    if (!before || before.ticketType !== 'delivery' || !before.needConstruction)
      throw new BadRequestException('无需施工的工单不能办理施工派单');
    if (before.currentNode !== 'construction' || !allowedStatuses.includes(before.status))
      throw new BadRequestException('当前施工阶段不可派单');
    await this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(ticket).where(eq(ticket.id, id)).for('update');
      if (!row || row.ticketType !== 'delivery' || !row.needConstruction ||
          row.currentNode !== 'construction' || !allowedStatuses.includes(row.status))
        throw new ConflictException('工单状态已变化，请刷新后重试');
      if ((row.deliveryRevision ?? 0) !== body.revision)
        throw new ConflictException('工单已更新，请刷新后重试');
      const previousValues = readDeliveryFieldValues(row.deliveryFields);
      const previousStaff = previousValues.constructionStaffId
        ? await tx.select({ name: staff.name }).from(staff)
            .where(eq(staff.id, previousValues.constructionStaffId)).limit(1)
        : [];
      const previousName = previousStaff[0]?.name || (previousValues.constructionStaffId ? '已指定服务商' : '未指定');
      const nextStatus = row.status === 'pending_dispatch' ? 'pending_construction' : row.status;
      const advanced = nextStatus !== row.status;
      const applied = await this.prepareAssignment(tx, row, body, nextStatus, user);
      const [fresh] = await tx.select().from(sysParam).where(eq(sysParam.paramKey, key(id))).for('update');
      const completedAt = new Date().toISOString();
      if (fresh) {
        const latest = JSON.parse(fresh.paramValue) as Job;
        await tx.update(sysParam).set({
          paramValue: JSON.stringify({
            ...latest,
            state: 'complete',
            constructionStaffId: applied.constructionStaffId,
            completedBy: user,
            completedAt,
          }),
          updatedBy: user,
          updatedAt: new Date(),
        }).where(eq(sysParam.paramKey, key(id)));
      } else {
        const [configRow] = await tx.select().from(sysParam).where(eq(sysParam.paramKey, CONFIG));
        const config = configRow ? JSON.parse(configRow.paramValue) as Partial<Job> : initial;
        const job: Job = {
          ...config,
          name: config.name ?? initial.name,
          state: 'complete',
          card: 'pending',
          constructionStaffId: applied.constructionStaffId,
          completedBy: user,
          completedAt,
        };
        await tx.insert(sysParam).values({
          paramKey: key(id),
          paramValue: JSON.stringify(job),
          createdBy: user,
        });
      }
      if (applied.oldDebugStaffId && applied.oldDebugStaffId !== applied.debugStaffId)
        await this.debugNotifications.cancelForStaff(tx, id, applied.oldDebugStaffId, user);
      if (row.dispatchMode !== 'none' && applied.debugStaffId)
        await this.debugNotifications.enqueue(tx, id, applied.debugStaffId, user);
      if (row.dispatchMode !== 'none' && applied.debugStaffId && !body.debugStaffId)
        await this.debugNotifications.enqueueBriefing(tx, id, applied.debugStaffId, user, body.revision + 1);
      await this.constructionNotifications.enqueue(tx, id, applied.constructionStaffId, user);
      if (advanced) {
        await this.managerNotifications.progress(tx, row, 'provider-assignment-completed',
          row.dispatchMode !== 'none' && applied.debugStaffId
            ? `施工派单完成，调试任务已分配给：${applied.debugStaffId}。`
            : '施工派单完成，施工路线进入待施工。', user);
      }
      const changes: TicketAuditChange[] = [
        { field: '施工服务商', before: previousName, after: applied.constructionStaffName },
        ...applied.transition,
      ];
      await tx.insert(ticketLog).values({
        ticketId: id,
        action: 'construction_provider_transfer',
        operator: user,
        content: buildTicketAudit(
          advanced
            ? '后台派单施工服务商：' + applied.constructionStaffName + '，施工节点进入待施工'
            : '后台转派施工服务商：' + applied.constructionStaffName,
          changes,
        ),
      });
    });
    await this.debugNotifications.deliver(id);
    await this.constructionNotifications.deliver(id);
    await this.managerNotifications.deliver(id);
    await this.refreshCard(id);
    return this.fields.get(id, undefined, roles);
  }
  async cancelExternalDebug(id: string, user: string, roles: string[]) {
    const assignment = await this.get(id, user, roles);
    if (!assignment.debugExternal || !assignment.debugStaffId)
      throw new BadRequestException('当前没有外派调试服务商');
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id));
    const values = readDeliveryFieldValues(row?.deliveryFields);
    const projectManagerId = values.projectManagerStaffId;
    if (!row || !projectManagerId) throw new BadRequestException('本工单没有项目负责人，不能取消外派');
    if (row.currentNode !== 'construction' || !['pending_construction', 'pending_dispatch'].includes(row.status))
      throw new ConflictException('当前施工阶段不能取消外派调试服务商');
    await this.db.transaction(async tx => {
      const updated = await tx.update(ticket).set({
        deliveryFields: {
          ...values,
          debugStaffId: projectManagerId,
          debugProjectLists: [],
          debugProjectList: '',
          debugProjectListUrl: '',
        },
        deliveryRevision: (row.deliveryRevision ?? 0) + 1,
        updatedBy: user,
        updatedAt: new Date(),
      }).where(and(eq(ticket.id, id), eq(ticket.deliveryRevision, row.deliveryRevision ?? 0))).returning({ id: ticket.id });
      if (!updated.length) throw new ConflictException('工单已更新，请刷新后重试');
      await this.debugNotifications.cancelForStaff(tx, id, assignment.debugStaffId, user);
      await this.debugNotifications.enqueue(tx, id, projectManagerId, user);
      await this.debugNotifications.enqueueBriefing(tx, id, projectManagerId, user, (row.deliveryRevision ?? 0) + 1);
      await tx.insert(ticketLog).values({
        ticketId: id,
        action: 'construction_cancel_external_debug',
        content: '施工派单取消外派调试服务商，调试任务回退给项目负责人：' + projectManagerId,
        operator: user,
      });
    });
    await this.debugNotifications.deliver(id);
    return { success: true, debugStaffId: projectManagerId };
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
                '施工服务商及施工资料已回填，施工节点待施工。办理时间：' + job.completedAt,
            },
          },
          {
            tag: 'action',
            actions: [
              {
                tag: 'button',
                text: { tag: 'plain_text', content: '查看工单' },
                // This card is sent to the provider-confirmation group. Group
                // members can read the assignment page, while the admin ticket
                // detail route is intentionally restricted to backend managers.
                url: baseUrl + '/delivery/provider-assignment/' + id,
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
