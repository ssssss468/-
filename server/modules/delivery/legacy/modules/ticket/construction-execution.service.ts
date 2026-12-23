import { appendArrival } from '@shared/delivery-source/arrival-time';
import {Optional,ForbiddenException} from '@nestjs/common';
import {z} from 'zod';
import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import {ConstructionReviewNotificationsService} from './construction-review-notifications.service';
import {ProjectManagerNotificationService} from '../../../project-manager-notification.service';
import {resolveCheckinAddress} from './amap-checkin-address';
import { AcceptanceExecutionService } from './acceptance-execution.service';
import { BriefingService } from './briefing.service';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import { buildTransitionChanges, type TicketAuditChange } from '@shared/delivery-source/ticket-audit';
import {
  constructionCommandSchema,
  constructionCustomerEvaluationSchema,
  constructionStateSchema,
  CONSTRUCTION_BASE_REQUIREMENTS,
  type ConstructionDocument,
  type ConstructionState,
  type CustomerAcceptanceView,
  type CustomerSubmittedEvaluation,
  type ConstructionCustomerEvaluation,
} from '@shared/delivery-source/api.interface';
import { debuggingState } from '@shared/delivery-source/debugging-execution';
import { constructionSubmitErrors } from '@shared/delivery-source/task-submit-validation';
import { ticket, ticketExecRecord, ticketLog, sysParam } from '../../database/schema';
import { DeliveryFieldsService } from './delivery-fields.service';
import { TicketSupportService, type TicketRow } from './ticket-support.service';
import { ConstructionBudgetService } from '../../../construction-budget.service';
import type { BudgetChecklistResult } from '@shared/delivery-source/construction-budget-checklist';
import { DebugReadinessService } from '../../../debug-readiness.service';

const reviewAcceptanceJobSchema = z.object({
  requirement: z.enum(['online', 'offline_customer']),
  userId: z.string(),
  staffId: z.string().nullable(),
  name: z.string(),
  state: z.enum(['pending', 'complete']),
  card: z.enum(['pending', 'sending', 'sent', 'failed']),
  attempts: z.number().int().nonnegative(),
  note: z.string(),
  submittedAt: z.iso.datetime({ offset: true }).optional(),
  submittedFiles: z.array(z.object({
    name: z.string().min(1),
    url: z.string().max(3000),
    filePath: z.string().max(2000),
  })).optional(),
}).passthrough();

type ChecklistSnapshot = { url: string; budget: BudgetChecklistResult };

@Injectable()
export class ConstructionExecutionService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly support: TicketSupportService,
    private readonly fields: DeliveryFieldsService,
    private readonly briefing: BriefingService,
    private readonly acceptance: AcceptanceExecutionService,
    private readonly budget: ConstructionBudgetService,
    private readonly managerNotifications: ProjectManagerNotificationService,
    @Optional() private readonly reviews?:ConstructionReviewNotificationsService,
    @Optional() private readonly readiness?: DebugReadinessService,
  ) {}

  private state(row: TicketRow): ConstructionState {
    const parsed = constructionStateSchema.safeParse(row.constructionExecution ?? {});
    if (!parsed.success) throw new BadRequestException('施工执行资料格式不正确，请联系管理员');
    return parsed.data;
  }
  private async debugState(id: string) {
    const rows = await this.db.select({ payload: ticketExecRecord.executionPayload })
      .from(ticketExecRecord)
      .where(and(eq(ticketExecRecord.ticketId, id), eq(ticketExecRecord.procedureName, '调试执行快照')))
      .orderBy(sql`${ticketExecRecord.happenedAt} desc`, sql`${ticketExecRecord.id} desc`)
      .limit(1);
    const parsed = debuggingState.safeParse((rows[0]?.payload as Record<string, unknown> | undefined)?.debugging ?? {});
    return parsed.success ? parsed.data : null;
  }
  private async debuggingCompleted(id: string, fields: Awaited<ReturnType<DeliveryFieldsService['get']>>): Promise<boolean> {
    if (!['onsite', 'remote'].includes(normalizeDebugMode(fields.debugMode) ?? '')) return true;
    const state = await this.debugState(id);
    if (!state || !state.receiptAt || (state.reviewRequired && state.reviewResult !== 'approved')) return false;
    return !!state.customerAt || ['offline_ours', 'none'].includes(fields.source.acceptanceRequirement ?? '');
  }
  async get(id: string, snapshot?: ChecklistSnapshot): Promise<ConstructionDocument> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.ticketType !== 'delivery') throw new BadRequestException('仅交付工单支持施工执行');
    const fields = await this.fields.get(id);
    const state = this.state(row);
    // Issue the customer credential as soon as a construction work order exists.
    // Approval only changes readiness; it no longer controls QR creation.
    if (row.needConstruction !== false && !state.customerToken) {
      state.customerToken = randomBytes(32).toString('hex');
      await this.db.update(ticket)
        .set({ constructionExecution: state })
        .where(and(eq(ticket.id, id), sql`(${ticket.constructionExecution}->>'customerToken') IS NULL`))
        .returning({ id: ticket.id });
    }
    const url = fields.values.constructionChecklistUrl;
    const budget = state.submittedAt
      ? { items: state.submittedBudget ?? [], error: undefined }
      : snapshot && snapshot.url === url ? snapshot.budget : await this.budget.parse(url);
    const requirements = this.requirements(budget.items);
    return {
      ticketId: id,
      revision: row.deliveryRevision ?? 0,
      appointmentAt: row.appointmentAt?.toISOString() ?? null,
      state,
      needsCustomer: true,
      customerIncludesAcceptance:
        fields.debugMode === 'none' && fields.source.acceptanceRequirement === 'offline_ours',
      requirementsReady: !budget.error,
      requirements,
      budgetItems: budget.items,
      budgetError: budget.error,
    };
  }
  private requirements(items: ConstructionDocument['budgetItems']) {
    const photos = items
      .filter(item => item.photo && item.photo !== '公司发货无需拍照')
      .map(item => ({
        key: item.key,
        label: item.name + '（第 ' + item.row + ' 行，合计 ' + item.quantity + '）· ' + item.photo,
        min: 1,
        max: 100,
        stage: 'process' as const,
      }));
    return [...CONSTRUCTION_BASE_REQUIREMENTS, ...photos];
  }
  private async persist(
    row: TicketRow,
    state: ConstructionState,
    patch: Partial<typeof ticket.$inferInsert>,
    revision: number,
    flushReviews = true,
    customerEvaluated = false,
  ): Promise<TicketAuditChange[]> {
    const acceptancePlan = patch.currentNode === 'acceptance' && patch.status === 'pending_acceptance' ? await this.acceptance.plan(row.id) : null;
    const transition = buildTransitionChanges(row, patch, 'delivery');
    await this.db.transaction(async tx => {
    const updated = await tx
      .update(ticket)
      .set({
        ...patch,
        ...(acceptancePlan ? {handlerStaffId: acceptancePlan.staffId} : {}),
        constructionExecution: state,
        deliveryRevision: revision + 1,
        updatedAt: new Date(),
      })
      .where(and(eq(ticket.id, row.id), sql`COALESCE(${ticket.deliveryRevision},0) = ${revision}`))
      .returning({ id: ticket.id });
    if (!updated.length) throw new ConflictException('工单已更新，请刷新后重试');
    if(acceptancePlan)await this.acceptance.enqueue(tx,row.id,acceptancePlan,patch.updatedBy||row.createdBy||'');
    if(patch.status==='pending_internal_acceptance')await this.reviews?.enqueue(tx,row,'submit');
    if(state.review?.result==='rejected'&&patch.status==='in_progress'&&(row.status==='pending_internal_acceptance'||this.state(row).review?.result==='approved'))await this.reviews?.enqueue(tx,row,'reject',state.review.reason);
    if(patch.status==='pending_internal_acceptance')await this.managerNotifications.progress(tx,{...row,deliveryRevision:revision+1},'construction-submitted','施工资料已提交，等待施工审核。',patch.updatedBy||row.createdBy||'');
    if(patch.status==='pending_customer_acceptance')await this.managerNotifications.progress(tx,{...row,deliveryRevision:revision+1},'construction-customer-waiting','施工审核已通过，等待客户扫码确认施工验收。',patch.updatedBy||row.createdBy||'');
    if(patch.currentNode==='acceptance')await this.managerNotifications.progress(tx,{...row,deliveryRevision:revision+1,handlerStaffId:acceptancePlan?.staffId??row.handlerStaffId},'construction-completed','施工路线已完成，验收路线已启动。',patch.updatedBy||row.createdBy||'');
    if(customerEvaluated)await this.managerNotifications.progress(tx,{...row,deliveryRevision:revision+1},'construction-customer-confirmed','客户已完成施工评价。',patch.updatedBy||row.createdBy||'');
    });
    if(patch.status==='pending_internal_acceptance'||patch.status==='pending_customer_acceptance'||patch.currentNode==='acceptance'||customerEvaluated)await this.managerNotifications.deliver(row.id);
    if(acceptancePlan)await this.acceptance.notify(row.id);
    if(this.reviews && flushReviews)void this.reviews.flush().catch(()=>{});
    return transition;
  }
  async command(id: string, input: unknown, operatorId: string, allowAnyWorker = false): Promise<ConstructionDocument> {
    if (!allowAnyWorker) await this.briefing.requireWorker(id, operatorId);
    const parsed = constructionCommandSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '施工字段格式不正确');
    const body = parsed.data,
      row = await this.support.getTicketOrThrow(id),
      state = this.state(row);
    if (row.ticketType !== 'delivery') throw new BadRequestException('仅交付工单支持施工执行');
    if (row.currentNode !== 'construction' || ['closed', 'cancelled'].includes(row.status))
      throw new BadRequestException('当前不能办理施工执行');
    if (body.revision !== (row.deliveryRevision ?? 0)) throw new ConflictException('工单已更新，请刷新后重试');
    if(body.action==='qr'){
      const doc = await this.get(id);
      if (body.revision !== doc.revision) throw new ConflictException('工单已更新，请刷新后重试');
      if(state.customerToken)return doc;
      state.customerToken=randomBytes(32).toString('hex');
      const transition = await this.persist(row,state,{updatedBy:operatorId},doc.revision);
      await this.support.writeLog(id,'construction_acceptance_qr','生成施工客户评价二维码（未提交，不推进流程）',operatorId,transition);
      return this.get(id);
    }
    if (state.completedAt || state.submittedAt)
      throw new BadRequestException('施工资料已提交，不能重复修改');
    if (body.action === 'autosave') {
      const checklist = body.draft.files.checklist ?? [];
      if (checklist.some(file => !file.filePath.startsWith('construction/' + id + '/')))
        throw new BadRequestException('施工检查清单必须上传到当前工单');
      state.draft = body.draft;
      await this.persist(row, state, { updatedBy: operatorId }, body.revision, false);
      return this.get(id);
    }
    const now = new Date(),
      patch: Partial<typeof ticket.$inferInsert> = { updatedBy: operatorId };
    let snapshot: ChecklistSnapshot | undefined;
    let content = '',
      recordType: 'checkin' | 'procedure' = 'procedure';
    if (body.action === 'correctArrival') {
      const recordedAt = state.signIn?.time ?? row.checkinAt?.toISOString();
      if (state.review || ['pending_internal_acceptance', 'pending_customer_acceptance'].includes(row.status))
        throw new BadRequestException('已提交的到场记录不可更正');
      if (body.visitIndex !== 0 || !recordedAt || recordedAt !== body.recordedAt)
        throw new BadRequestException('施工签到记录不匹配，请刷新后重试');
      const history = appendArrival(state.arrivalHistory, body, operatorId);
      if (history === state.arrivalHistory) return this.get(id);
      state.arrivalHistory = history;
      await this.persist(row, state, patch, body.revision, false);
      return this.get(id);
    }
    if (body.action === 'appointment') {
      patch.appointmentAt = new Date(body.appointmentAt);
      content = '预约上门时间：' + body.appointmentAt;
    } else if (body.action === 'sign') {
      const repairing=state.signIn?.longitude===0&&state.signIn?.latitude===0;
      if ((state.signIn || row.checkinAt)&&!repairing) throw new BadRequestException('已签到，请勿重复签到');
      const address=await resolveCheckinAddress(body.longitude,body.latitude);
      state.signIn = {
        time: state.signIn?.time??now.toISOString(),
        longitude: body.longitude,
        latitude: body.latitude,
        address,
      };
      patch.checkinAt = row.checkinAt??now;
      patch.actualStart = row.actualStart ?? now;
      patch.status = 'in_progress';
      content = repairing?'补充真实签到位置（保留原签到时间）':'施工首次签到';
      recordType = 'checkin';
    } else {
      if(body.action==='submit'&&!state.signIn&&!row.checkinAt)throw new BadRequestException('提交前请先完成签到');
      const checklist=body.draft.files.checklist??[];
      if(checklist.some(file=>!file.filePath.startsWith('construction/'+id+'/')))throw new BadRequestException('施工检查清单必须上传到当前工单');
      state.draft = body.draft;
      content = body.action === 'save' ? '保存施工执行资料（未提交）' : '保存当日进度';
      if (body.action === 'save' || body.action === 'progress') {
        const fields = await this.fields.get(id);
        const url = fields.values.constructionChecklistUrl;
        snapshot = { url, budget: await this.budget.parse(url) };
        const requirements = this.requirements(snapshot.budget.items);
        state.draftSaves.push({
          requirements: requirements.map(({ key, label }) => ({ key, label })),
          savedAt: now.toISOString(),
          revision: body.revision + 1,
          appointmentAt: row.appointmentAt?.toISOString() ?? null,
          draft: structuredClone(body.draft),
        });
      }
      if (body.action === 'progress') {
        const pct = Number(body.draft.progressPct);
        if (
          !body.draft.progressPct.trim() ||
          !Number.isFinite(pct) ||
          pct < 0 ||
          pct > 100 ||
          !body.draft.progressNote.trim()
        )
          throw new BadRequestException('请填写完成比例和当日进度说明');
        state.progress.push({
          time: now.toISOString(),
          pct,
          note: body.draft.progressNote,
          reason: body.draft.abnormalReason,
        });
      }
      if (body.action === 'submit') {
        if (!row.appointmentAt) throw new BadRequestException('提交前请先预约上门');
        if (state.signIn?.longitude === 0 && state.signIn?.latitude === 0) throw new BadRequestException('提交前请补充真实签到位置');
        const doc = await this.get(id);
        if (body.revision !== doc.revision) throw new ConflictException('工单已更新，请刷新后重试');
        const errors = constructionSubmitErrors(doc, body.draft);
        if (errors.length) throw new BadRequestException('请补齐：'+errors.join('、'));
        state.submittedBudget = doc.budgetItems;
        state.submittedAt = now.toISOString();
        state.checklistPolicyVersion = 1;
        content = '完工影像提交';
        state.review={result:'pending',reason:'',reviewer:null,at:null};
        const fields = await this.fields.get(id);
        state.submissions.push({
          submittedAt: state.submittedAt,
          sourceUrl: fields.values.constructionChecklistUrl,
          budget: structuredClone(doc.budgetItems),
          draft: structuredClone(body.draft),
          review: { ...state.review },
        });
        patch.status='pending_internal_acceptance';
        content+='，等待施工审核';
      }
    }
    const transition = await this.persist(row, state, patch, body.revision);
    await this.db.insert(ticketExecRecord).values({
      ticketId: id,
      recordNo: await this.support.nextExecRecordNo(),
      deliveryNode: 'construction',
      recordType,
      staffId: row.handlerStaffId,
      happenedAt: now,
      procedureName:
        body.action === 'appointment' ? '预约上门' : body.action === 'submit' ? '完工影像' : null,
      actionName: content,
      executionPayload:
        body.action === 'sign'
          ? { ...state.signIn }
          : body.action === 'appointment'
            ? { appointmentAt: body.appointmentAt }
            : body.draft,
      // 验收令牌不写入日志或执行记录。
    });
    await this.support.writeLog(id, 'construction_' + body.action, content, operatorId, transition);
    return this.get(id, snapshot);
  }
  private async reviewCapability(row: TicketRow, state: ConstructionState) {
    const pending = row.currentNode === 'construction' && row.status === 'pending_internal_acceptance' && state.review?.result === 'pending';
    if (pending) return { canReview: true, canChangeResult: true, reviewMode: 'initial' as const, reviewBlockReason: '' };
    if (!state.review || state.review.result === 'pending' || ['closed', 'cancelled'].includes(row.status))
      return { canReview: false, canChangeResult: false, reviewMode: 'unavailable' as const, reviewBlockReason: '当前没有可修改的施工审核结果' };
    const result = { canReview: true, canChangeResult: true, reviewMode: 'amend' as const, reviewBlockReason: '' };
    const submission = state.submissions.at(-1);
    const submittedAt = submission?.submittedAt ?? state.submittedAt;
    let reason = !submittedAt ? '历史施工提交快照缺失，只能更正当前结论的说明' : '';
    if (state.customerReceivedAt) reason = '客户已提交施工评价，只能更正当前结论的说明';
    if (state.review.result === 'rejected' && (!submission || JSON.stringify(state.draft) !== JSON.stringify(submission.draft)))
      reason = '施工整改资料已变更或原提交快照缺失，请等待重新提交；当前只能更正审核说明';
    const values = readDeliveryFieldValues(row.deliveryFields);
    if (values.acceptanceFiles.length || row.acceptAt)
      reason = '验收资料已办理，只能更正当前结论的说明';
    if (!reason) {
      const [execution] = await this.db.select({ id: ticketExecRecord.id }).from(ticketExecRecord)
        .where(and(eq(ticketExecRecord.ticketId, row.id), inArray(ticketExecRecord.deliveryNode, ['debugging', 'acceptance']))).limit(1);
      const [operation] = await this.db.select({ id: ticketLog.id }).from(ticketLog)
        .where(and(eq(ticketLog.ticketId, row.id), inArray(ticketLog.action, ['subsystem_association', 'delivery_acceptance_save', 'delivery_acceptance_submit']))).limit(1);
      if (execution || operation) reason = '后续调试或验收已实际办理，只能更正当前结论的说明';
    }
    if (!reason) {
      const [saved] = await this.db.select({ paramValue: sysParam.paramValue }).from(sysParam)
        .where(eq(sysParam.paramKey, 'delivery-acceptance-task:' + row.id)).limit(1);
      if (saved) {
        try {
          const parsed = reviewAcceptanceJobSchema.safeParse(JSON.parse(saved.paramValue));
          if (!parsed.success) throw new Error('验收任务记录格式不正确');
          const job = parsed.data;
          if (job.state === 'complete' || job.submittedAt || job.note.trim() || job.submittedFiles?.length)
            reason = '验收资料已办理，只能更正当前结论的说明';
        } catch {
          reason = '验收任务记录无法核验，暂不能改变结论；可以更正审核说明';
        }
      }
    }
    if (reason) return { ...result, canChangeResult: false, reviewBlockReason: reason };
    return result;
  }
  async reviewInfo(id: string, user: string, roles?: string[]) {
    if (!this.reviews) throw new ForbiddenException('施工审核未配置');
    await this.reviews.requireReviewer(user, roles);
    const row = await this.support.getTicketOrThrow(id), execution = await this.get(id);
    if ((row.deliveryRevision ?? 0) !== execution.revision)
      throw new ConflictException('工单已更新，请刷新后重新读取审核结果');
    return {
      ticket: { id: row.id, ticketNo: row.ticketNo, title: row.title, currentNode: row.currentNode, status: row.status, checkinAt: row.checkinAt?.toISOString() ?? null },
      execution, revision: execution.revision, ...await this.reviewCapability(row, execution.state),
    };
  }
  async review(id: string, input: unknown, user: string, roles?: string[]) {
    const parsed = z.object({ revision: z.number().int().nonnegative(), approve: z.boolean(), reason: z.string().trim().max(4000).default('') }).strict().safeParse(input);
    if (!parsed.success) throw new BadRequestException('审核结果格式不正确');
    const body = parsed.data, info = await this.reviewInfo(id, user, roles);
    if (!info.canReview) throw new BadRequestException(info.reviewBlockReason);
    if (body.revision !== info.revision) throw new ConflictException('工单已更新，请刷新');
    if (!body.approve && !body.reason) throw new BadRequestException('请填写不通过原因');
    const row = await this.support.getTicketOrThrow(id), state = info.execution.state;
    if ((row.deliveryRevision ?? 0) !== body.revision || row.currentNode !== info.ticket.currentNode || row.status !== info.ticket.status)
      throw new ConflictException('工单已更新，请刷新');
    const previous = state.review ? { ...state.review } : null;
    const nextResult = body.approve ? 'approved' : 'rejected';
    if (previous?.result === nextResult && previous.reason === body.reason) return info;
    const changedResult = previous?.result !== nextResult;
    if (changedResult && !info.canChangeResult) throw new BadRequestException(info.reviewBlockReason);
    const submission = state.submissions.at(-1), submittedAt = submission?.submittedAt ?? state.submittedAt;
    if (!submittedAt && changedResult) throw new BadRequestException('缺少原施工提交记录，不能修改审核结论');
    const now = new Date().toISOString();
    state.review = { result: nextResult, reason: body.reason, reviewer: user, at: now };
    state.reviewHistory.push({ submittedAt: submittedAt ?? previous?.at ?? now, changedAt: now, operator: user, previous, next: { ...state.review } });
    if (submission) submission.review = { ...state.review };
    let patch: Partial<typeof ticket.$inferInsert> = { updatedBy: user };
    if (changedResult) {
      if (!body.approve) {
        const worker = readDeliveryFieldValues(row.deliveryFields).constructionStaffId || (row.currentNode === 'construction' ? row.handlerStaffId : null);
        if (!worker) throw new BadRequestException('施工服务商资料缺失，不能安全退回，请先核对人员档案');
        state.submittedAt = null;
        state.completedAt = null;
        patch = { ...patch, currentNode: 'construction', status: 'in_progress', handlerStaffId: worker, closedAt: null };
      } else {
        state.submittedAt = submittedAt;
        if (info.execution.needsCustomer) {
          state.customerToken ??= randomBytes(32).toString('hex');
          patch = { ...patch, currentNode: 'construction', status: 'pending_customer_acceptance' };
        } else {
          state.completedAt = now;
          patch = { ...patch, ...await this.nextNode(id) };
        }
      }
    }
    const transition = await this.persist(row, state, patch, body.revision);
    await this.support.writeLog(id, info.reviewMode === 'amend' ? 'construction_review_amend' : 'construction_review',
      (info.reviewMode === 'amend' ? '更正施工审核结果：' : '') + (body.approve ? '施工审核通过' : '施工审核不通过') + (body.reason ? '：' + body.reason : ''), user, transition);
    return this.reviewInfo(id, user, roles);
  }
  private async nextNode(id: string): Promise<Partial<typeof ticket.$inferInsert>> {
    const fields = await this.fields.get(id);
    const row = this.readiness ? await this.support.getTicketOrThrow(id) : null;
    let debugStatus: string = row && this.readiness ? await this.readiness.preparationStatus({
      ...row, currentNode: 'debugging', status: 'pending_subsystem',
      constructionExecution: { ...(row.constructionExecution as object ?? {}), completedAt: new Date().toISOString() },
    }) : fields.values.subsystemIds.length ? 'pending_debugging' : 'pending_subsystem';
    const debugState = await this.debugState(id);
    if (debugState?.receiptAt) {
      if (!debugState.customerAt) debugStatus = 'pending_customer_acceptance';
      else if (debugState.reviewRequired && debugState.reviewResult !== 'approved') debugStatus = 'pending_internal_acceptance';
    }
    return fields.debugMode !== 'none' && !(await this.debuggingCompleted(id, fields))
      ? {
          currentNode: 'debugging',
          status: debugStatus,
          handlerStaffId: fields.values.debugStaffId || null,
        }
      : ['offline_ours','none'].includes(fields.source.acceptanceRequirement??'') || await this.acceptance.submitted(id)
        ? { currentNode: 'acceptance', status: 'completed', closedAt: new Date() }
        : { currentNode: 'acceptance', status: 'pending_acceptance' };
  }
  private async customerRow(id: string, token: string) {
    if (!/^[a-f0-9]{64}$/.test(token)) throw new NotFoundException('验收链接无效');
    const row = await this.support.getTicketOrThrow(id),
      state = this.state(row);
    if (
      row.ticketType !== 'delivery' ||
      !state.customerToken ||
      row.status === 'cancelled' ||
      !/^[a-f0-9]{64}$/.test(state.customerToken) ||
      !timingSafeEqual(Buffer.from(token), Buffer.from(state.customerToken))
    )
      throw new NotFoundException('验收链接无效');
    return { row, state };
  }
  async customerView(id: string, token: string): Promise<CustomerAcceptanceView> {
    const { row, state } = await this.customerRow(id, token);
    const fields = await this.fields.get(id);
    return {
      ticketNo: row.ticketNo,
      projectName: fields.contractName ?? fields.projectName,
      serviceAddress: fields.values.serviceAddress || null,
      receivedAt: state.customerReceivedAt,
      ready: true,
      includesAcceptance: fields.debugMode === 'none' && fields.source.acceptanceRequirement === 'offline_ours',
      evaluation: state.customerEvaluation,
    };
  }
  async submittedCustomerView(id: string, token: string): Promise<CustomerSubmittedEvaluation> {
    const { state } = await this.customerRow(id, token);
    if (!state.customerReceivedAt) return { submitted: false, view: null };
    return { submitted: true, view: await this.customerView(id, token) };
  }
  async confirmCustomer(id: string, token: string, input?: unknown, submitter?: Pick<ConstructionCustomerEvaluation, 'submitterAccount' | 'submitterPhone' | 'submitterLoginProvider'>): Promise<CustomerAcceptanceView> {
    const { row, state } = await this.customerRow(id, token);
    if (state.customerReceivedAt) return this.customerView(id, token);
    const parsed = constructionCustomerEvaluationSchema.safeParse({ ...(input && typeof input === 'object' ? input : {}), ...(submitter ?? {}) });
    if (!parsed.success) throw new BadRequestException('客户评价内容格式不正确或超出长度要求');
    if (parsed.data.qualityRating === null || parsed.data.serviceRating === null || parsed.data.efficiencyRating === null)
      throw new BadRequestException('请完成全部施工质量评价');
    const fields = await this.fields.get(id);
    const includesAcceptance = fields.debugMode === 'none' && fields.source.acceptanceRequirement === 'offline_ours';
    if (includesAcceptance) {
      if (!parsed.data.acceptor || !parsed.data.acceptanceResult || !parsed.data.handoverNote)
        throw new BadRequestException('请填写验收人、验收结果和移交内容说明');
      if (parsed.data.acceptanceNormal !== '是') throw new BadRequestException('验收异常须先完成整改');
      if (!Number.isFinite(Date.parse(parsed.data.acceptanceAt))) throw new BadRequestException('请填写有效验收时间');
      if (!Number.isFinite(Number(parsed.data.acceptanceMinutes)) || !(Number(parsed.data.acceptanceMinutes) > 0)) throw new BadRequestException('客户评价时长须为大于0的有效数字');
    }
    const evaluation = {
      ...parsed.data,
      contactPhone: submitter?.submitterPhone || parsed.data.contactPhone || '',
    };
    state.customerEvaluation = includesAcceptance
      ? evaluation
      : constructionCustomerEvaluationSchema.parse({
        ...evaluation,
        acceptanceNormal: '',
        acceptor: '',
        acceptanceAt: '',
        acceptanceResult: '',
        handoverNote: '',
        acceptanceMinutes: '',
      });
    state.customerReceivedAt = new Date().toISOString();
    const canAdvance = !!state.submittedAt && row.currentNode === 'construction' && row.status === 'pending_customer_acceptance' && state.review?.result === 'approved';
    if (canAdvance) state.completedAt = state.customerReceivedAt;
    const transition = await this.persist(row, state, canAdvance ? await this.nextNode(id) : {}, row.deliveryRevision ?? 0, true, true);
    // 客户身份由持有本次验收凭据证明，不伪造内部员工操作人。
    await this.support.writeLog(
      id,
      'construction_customer_acceptance',
      includesAcceptance ? '客户扫码提交施工评价及我方模板验收信息，施工执行完成' : '客户扫码提交施工评价，施工执行完成',
      null,
      transition,
    );
    return this.customerView(id, token);
  }
}
