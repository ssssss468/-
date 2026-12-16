import { briefingFilesFor, type BriefingPurpose } from './briefing-files.config';
import { providerAssignmentSchema } from '@shared/provider-assignment';
import { associationGroupConfigSchema } from '@shared/delivery-association';
import { DeliveryBotService } from './delivery-bot.service';
import { DebugTaskNotificationService } from './debug-task-notification.service';
import { DEFAULT_PROVIDER_ASSIGNMENT_GROUP, PROVIDER_ASSIGNMENT_CONFIG } from './provider-assignment-group';
import {
  SEARCH_PAGE_SIZE,
  boundedFuzzySearch,
  normalizeKeyword,
  normalizePage,
} from './provider-search';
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
  ServiceUnavailableException,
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
import { DeliveryDirectoryService } from './directory.service';
import { text, ids, type BaseRow } from '../service-center/base-value';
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
const CONFIG = PROVIDER_ASSIGNMENT_CONFIG,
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
type ProviderContactCandidate = {
  id: string;
  name: string;
  providerId: string;
  sourceStaffId: string;
  sourceRecordId: string;
  providerKey: string;
  providerName: string;
  userId?: string;
  staffRecord?: BaseRow;
  unavailableReason?: string;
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
    private readonly directory: DeliveryDirectoryService,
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
      constructionStaffId: values.constructionStaffId,
      debugStaffId: values.debugStaffId,
      constructionChecklistUrl: values.constructionChecklistUrl,
      constructionProjectListUrl: values.constructionProjectListUrl,
      constructionProjectList: values.constructionProjectList,
      debugProjectListUrl: values.debugProjectListUrl,
      debugProjectList: values.debugProjectList,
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
  /** 服务商下拉（第一级）：底表 A1 服务商档案（准入状态=通过）。2026-12-15 起不再依赖「是否仍在合作」字段：底表已删除该列，改为仅按准入状态过滤（选项只含 待审批/通过/待提交）。 */
  async providerOptions(id: string, user: string, roles: string[]) {
    await this.get(id, user, roles);
    return this.providerOptionsPage(id, user, roles, '');
  }

  async providerOptionsPage(id: string, user: string, roles: string[], keyword: string, page = 1) {
    await this.get(id, user, roles);
    let search: string;
    let pageNumber: number;
    try {
      search = normalizeKeyword(keyword);
      pageNumber = normalizePage(page);
    } catch {
      throw new BadRequestException('搜索参数不正确');
    }
    const providers = (await this.approvedProviderArchive())
      .map(({ id, name }) => ({ id, name }))
      .sort((left, right) => left.name.localeCompare(right.name, 'zh-Hans-CN'));
    return boundedFuzzySearch(providers, search, option => option.name, pageNumber);
  }
  private async providerDirectoryRows(key: 'providerArchive' | 'providerContacts' | 'staff', fields: string[]) {
    const rows: BaseRow[] = [];
    let cursor: string | undefined;
    const cursors = new Set<string>();
    do {
      const page = await this.base.search(key, fields, undefined, cursor, 500);
      if (!Array.isArray(page.items))
        throw new ServiceUnavailableException('服务商资料返回格式异常，请重试');
      rows.push(...page.items);
      if (!page.has_more) return rows;
      if (!page.page_token || cursors.has(page.page_token))
        throw new ServiceUnavailableException('服务商资料分页异常，请重试');
      cursors.add(page.page_token);
      cursor = page.page_token;
    } while (cursor);
    return rows;
  }
  private async approvedProviderArchive() {
    const rows = await this.providerDirectoryRows('providerArchive', ['服务商名称', '服务商ID', '准入状态']);
    const providers: { key: string; id: string; name: string }[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      const key = text(row.fields['服务商ID']).trim() || row.record_id || '';
      if (!key) continue;
      if (seen.has(key))
        throw new ServiceUnavailableException('服务商标识重复，请先核实服务商档案');
      seen.add(key);
      const name = text(row.fields['服务商名称']).trim();
      const admit = text(row.fields['准入状态']).trim();
      if (!name || admit !== '通过') continue;
      providers.push({ key, id: uuidKind('providers', key), name });
    }
    return providers;
  }
  async eligibleExternalStaff(providerId?: string) {
    const providers = await this.approvedProviderArchive();
    const selected = providerId ? providers.find(provider => provider.id === providerId || provider.key === providerId) : null;
    if (providerId && !selected)
      throw new BadRequestException('所选服务商未通过准入或已移除，请重新选择');
    const byKey = new Map(providers.map(provider => [provider.key, provider]));
    const contacts = await this.providerDirectoryRows('providerContacts', ['姓名', '服务商ID', '角色状态', '飞书用户ID']);
    const staffRows = contacts.some(row => text(row.fields['飞书用户ID']).trim())
      ? await this.providerDirectoryRows('staff', []) : [];
    const byUser = new Map<string, BaseRow[]>();
    for (const row of staffRows) {
      const userId = text(row.fields['妙搭用户ID']).trim();
      if (userId) byUser.set(userId, [...(byUser.get(userId) ?? []), row]);
    }
    const seen = new Set<string>();
    const people: ProviderContactCandidate[] = [];
    for (const row of contacts) {
      const recordId = row.record_id || '';
      if (!recordId) continue;
      if (seen.has(recordId))
        throw new ServiceUnavailableException('服务商联系人资料重复，请核实后重试');
      seen.add(recordId);
      const provider = byKey.get(text(row.fields['服务商ID']).trim());
      const name = text(row.fields['姓名']).trim();
      if (!provider || !name || text(row.fields['角色状态']).trim() !== '启用') continue;
      const sourceStaffId = uuidKind('staff', recordId);
      const userId = text(row.fields['飞书用户ID']).trim();
      const matches = byUser.get(userId) ?? [];
      const staffRecord = matches.length === 1 ? matches[0] : undefined;
      const unavailableReason = !userId ? undefined : !/^\d{1,30}$/.test(userId)
        ? '飞书用户ID不是有效的妙搭登录用户ID，请核实服务商联系人档案'
        : matches.length > 1 ? '该飞书账号对应多个正式服务人员档案，请核实后重新选择'
        : !staffRecord ? '该飞书账号尚未关联正式服务人员档案，请先维护服务人员账号'
        : text(staffRecord.fields['状态']) !== '在岗' ? '该飞书账号关联的正式服务人员已停用，请重新选择'
        : !staffRecord.record_id ? '正式服务人员记录标识缺失，请核实后重新选择' : undefined;
      people.push({
        id: staffRecord?.record_id && !unavailableReason ? uuidKind('staff', staffRecord.record_id) : sourceStaffId,
        name: staffRecord && !unavailableReason ? text(staffRecord.fields['姓名']).trim() || name : name,
        providerId: provider.id, sourceStaffId, sourceRecordId: recordId,
        providerKey: provider.key, providerName: provider.name,
        ...(userId ? { userId } : {}),
        ...(staffRecord ? { staffRecord } : {}),
        ...(unavailableReason ? { unavailableReason } : {}),
      });
    }
    const bindings = new Map<string, number>();
    for (const person of people) if (person.userId) bindings.set(person.userId, (bindings.get(person.userId) ?? 0) + 1);
    for (const person of people) if (person.userId && bindings.get(person.userId)! > 1) {
      person.unavailableReason = '该飞书账号绑定多个启用服务商联系人，请核实后重新选择';
      person.id = person.sourceStaffId;
    }
    return people.filter(person => !selected || person.providerId === selected.id)
      .sort((left, right) => left.name.localeCompare(right.name, 'zh-Hans-CN'));
  }
  async resolveExternalStaff(id: string, candidates?: ProviderContactCandidate[]) {
    const matches = (candidates ?? await this.eligibleExternalStaff())
      .filter(person => person.id === id || person.sourceStaffId === id);
    if (matches.length !== 1)
      throw new BadRequestException(matches.length ? '所选人员对应多个服务商联系人，请核实后重新选择' : '所选人员不属于已准入服务商的启用联系人，请重新选择');
    const person = matches[0];
    if (person.unavailableReason) throw new BadRequestException(person.unavailableReason);
    return person;
  }
  async materializeExternalStaff(person: ProviderContactCandidate, database: PostgresJsDatabase = this.db) {
    if (person.unavailableReason) throw new BadRequestException(person.unavailableReason);
    if (person.userId) {
      const [receiver] = await this.auth.getBatchLarkUserIds([person.userId]);
      if (!receiver) throw new BadRequestException('所选执行人员的飞书身份无法匹配，请核实账号后重试');
    }
    if (person.staffRecord) {
      await this.directory.syncStaffRecords([person.staffRecord], database);
    } else {
      await database.insert(serviceProvider).values({
        id: person.providerId, providerNo: 'BASE-' + person.providerKey,
        name: person.providerName, providerType: 'external',
      }).onConflictDoNothing();
      await database.insert(staff).values({
        id: person.id, staffNo: 'BASE-' + person.sourceRecordId,
        name: person.name, phone: '-', staffType: 'provider_engineer',
        providerId: person.providerId, status: 'active', platformUserId: null,
      }).onConflictDoUpdate({
        target: staff.id, set: {
          name: person.name, providerId: person.providerId,
          status: 'active', platformUserId: null, updatedAt: new Date(),
        },
      });
    }
    const [record] = await database.select().from(staff).where(eq(staff.id, person.id));
    if (!record || record.status !== 'active' || (person.userId && record.platformUserId !== person.userId))
      throw new BadRequestException('执行人员账号同步结果不一致，请刷新后重试');
    return record;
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
  ) {
    await this.get(id, user, roles);
    let search: string;
    let pageNumber: number;
    try {
      search = normalizeKeyword(keyword);
      pageNumber = normalizePage(page);
    } catch {
      throw new BadRequestException('搜索参数不正确');
    }
    if (!providerId) return { items: [], hasMore: false };
    const people = (await this.eligibleExternalStaff(providerId))
      .map(({ id, name, unavailableReason }) => ({ id, name, ...(unavailableReason ? { unavailableReason } : {}) }))
      .sort((left, right) => left.name.localeCompare(right.name, 'zh-Hans-CN'));
    return boundedFuzzySearch(people, search, option => option.name, pageNumber);
  }
  async projectListOptions(id: string, user: string, roles: string[], purpose: BriefingPurpose) {
    await this.get(id, user, roles);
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
    if (!body.debugProviderId && body.debugStaffId)
      throw new BadRequestException('请先选择调试服务商');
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
    const constructionContacts = await this.eligibleExternalStaff(body.constructionProviderId);
    if (!constructionContacts.some(person => person.id === body.constructionStaffId))
      throw new BadRequestException('所选施工人员不在当前服务商启用联系人中，请重新选择');
    if (body.debugProviderId) {
      const debugContacts = await this.eligibleExternalStaff(body.debugProviderId);
      if (body.debugStaffId && !debugContacts.some(person => person.id === body.debugStaffId))
        throw new BadRequestException('所选调试人员不在当前服务商启用联系人中，请重新选择');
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
      if (!needsDebug && body.debugProviderId)
        throw new BadRequestException('无需调试的工单不填写调试服务商');
      if (needsDebug && body.debugStaffId && !body.debugProjectList)
        throw new BadRequestException('请选择调试交底资料');
      if (body.debugProjectList && (!needsDebug || !body.debugStaffId))
        throw new BadRequestException('未填写调试服务商时不填写调试交底资料');
      const resolveFile = (purpose: BriefingPurpose, name: string, label: string) => {
        if (!name) return '';
        const file = this.briefingFiles(purpose).find(item => item.name === name);
        if (!file) throw new BadRequestException(label + '交底资料选项无效，请重新选择');
        return file.url;
      };
      const constructionProjectListUrl = resolveFile('construction', body.constructionProjectList, '施工');
      const debugProjectListUrl = resolveFile('debugging', body.debugProjectList, '调试');
      const selected = [...new Set([body.constructionStaffId, body.debugStaffId].filter(Boolean))];
      const candidates = await this.eligibleExternalStaff();
      const resolved = new Map<string, ProviderContactCandidate>();
      for (const selectedId of selected)
        resolved.set(selectedId, await this.resolveExternalStaff(selectedId, candidates));
      for (const person of new Map([...resolved.values()].map(person => [person.id, person])).values())
        await this.materializeExternalStaff(person, tx);
      const constructionStaffId = resolved.get(body.constructionStaffId)!.id;
      const selectedNames = selected.map(selectedId => resolved.get(selectedId)!.name);
      const existingValues = readDeliveryFieldValues(row.deliveryFields);
      let debugStaffId = body.debugStaffId ? resolved.get(body.debugStaffId)!.id : '';
      let debugGrid: { gridId: string; staffId: string; name: string } | null = null;
      if (needsDebug && !debugStaffId) {
        const manager = await this.fields.resolveManager(
          existingValues.province || row.province || '',
          existingValues.city || row.city || '',
          existingValues.district || row.district || '',
          existingValues.town,
        );
        if (!manager.staffId || !manager.gridId)
          throw new BadRequestException('服务地址未匹配到网格员，请检查服务地址及服务网格后重新提交');
        const [person] = await tx.select().from(staff).where(eq(staff.id, manager.staffId));
        if (!person || person.status !== 'active')
          throw new BadRequestException('匹配到的网格员未启用，请检查服务网格后重新提交');
        if (!person.platformUserId)
          throw new BadRequestException('匹配到的网格员未绑定飞书账号，请先绑定后重新提交');
        debugStaffId = person.id;
        debugGrid = { gridId: manager.gridId, staffId: person.id, name: person.name };
      }
      const values = {
        ...existingValues,
        constructionStaffId,
        debugStaffId,
        ...(debugGrid ? { projectManagerStaffId: debugGrid.staffId } : {}),
        constructionChecklistUrl: body.constructionChecklistUrl,
        constructionProjectListUrl,
        debugProjectListUrl,
        constructionProjectList: body.constructionProjectList,
        debugProjectList: needsDebug && body.debugStaffId ? body.debugProjectList : '',
      };
      await tx
        .update(ticket)
        .set({
          deliveryFields: values,
          ...(debugGrid ? { gridId: debugGrid.gridId } : {}),
          deliveryRevision: body.revision + 1,
          handlerStaffId: constructionStaffId,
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
      if (needsDebug && debugStaffId)
        await this.debugNotifications.enqueue(tx, id, debugStaffId, user);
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
              : debugGrid
                ? '；调试服务商由服务网格兜底：' + debugGrid.name
                : '；无需调试') +
            '；施工清单已登记' +
            '；施工交底资料 ' + body.constructionProjectList +
            (needsDebug && body.debugStaffId && body.debugProjectList
              ? '；调试交底资料 ' + body.debugProjectList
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
