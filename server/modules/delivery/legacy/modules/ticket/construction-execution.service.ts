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
import { and, eq, sql } from 'drizzle-orm';
import {
  constructionCommandSchema,
  constructionStateSchema,
  CONSTRUCTION_BASE_REQUIREMENTS,
  type ConstructionDocument,
  type ConstructionState,
  type CustomerAcceptanceView,
} from '@shared/delivery-source/api.interface';
import { ticket, ticketExecRecord } from '../../database/schema';
import { DeliveryFieldsService } from './delivery-fields.service';
import { TicketSupportService, type TicketRow } from './ticket-support.service';

@Injectable()
export class ConstructionExecutionService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly support: TicketSupportService,
    private readonly fields: DeliveryFieldsService,
    private readonly briefing: BriefingService,
    private readonly acceptance: AcceptanceExecutionService,
  ) {}

  private state(row: TicketRow): ConstructionState {
    const parsed = constructionStateSchema.safeParse(row.constructionExecution ?? {});
    if (!parsed.success) throw new BadRequestException('施工执行资料格式不正确，请联系管理员');
    return parsed.data;
  }
  async get(id: string): Promise<ConstructionDocument> {
    const row = await this.support.getTicketOrThrow(id);
    if (row.ticketType !== 'delivery') throw new BadRequestException('仅交付工单支持施工执行');
    const fields = await this.fields.get(id);
    return {
      ticketId: id,
      revision: row.deliveryRevision ?? 0,
      appointmentAt: row.appointmentAt?.toISOString() ?? null,
      state: this.state(row),
      needsCustomer:
        fields.debugMode === 'none' && fields.source.acceptanceRequirement === 'online',
      // 清单的完整映射尚未接入，不能以底线影像数量替代清单逐项核查。
      requirementsReady: false,
      requirements: CONSTRUCTION_BASE_REQUIREMENTS,
    };
  }
  private async persist(
    row: TicketRow,
    state: ConstructionState,
    patch: Partial<typeof ticket.$inferInsert>,
    revision: number,
  ) {
    const acceptancePlan = patch.currentNode === 'acceptance' && patch.status === 'pending_acceptance' ? await this.acceptance.plan(row.id) : null;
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
    });
    if(acceptancePlan)await this.acceptance.notify(row.id);
  }
  async command(id: string, input: unknown, operatorId: string): Promise<ConstructionDocument> {
    await this.briefing.requireWorker(id, operatorId);
    const parsed = constructionCommandSchema.safeParse(input);
    if (!parsed.success)
      throw new BadRequestException(parsed.error.issues[0]?.message ?? '施工字段格式不正确');
    const body = parsed.data,
      row = await this.support.getTicketOrThrow(id),
      doc = await this.get(id),
      state = doc.state;
    if (
      row.currentNode !== 'construction' ||
      ['closed', 'completed', 'cancelled', 'pending_dispatch'].includes(row.status)
    )
      throw new BadRequestException('当前不能办理施工执行');
    if (body.revision !== doc.revision) throw new ConflictException('工单已更新，请刷新后重试');
    if (state.completedAt || state.submittedAt)
      throw new BadRequestException('施工资料已提交，不能重复修改');
    const now = new Date(),
      patch: Partial<typeof ticket.$inferInsert> = { updatedBy: operatorId };
    let content = '',
      recordType: 'checkin' | 'procedure' = 'procedure';
    if (body.action === 'appointment') {
      if (state.signIn || row.checkinAt) throw new BadRequestException('已签到，不能更改本次预约');
      patch.appointmentAt = new Date(body.appointmentAt);
      content = '预约上门时间：' + body.appointmentAt;
    } else if (body.action === 'sign') {
      if (!row.appointmentAt) throw new BadRequestException('请先填写预约上门时间后再签到');
      if (state.signIn || row.checkinAt) throw new BadRequestException('已签到，请勿重复签到');
      state.signIn = {
        time: now.toISOString(),
        longitude: body.longitude,
        latitude: body.latitude,
        address: '',
      };
      patch.checkinAt = now;
      patch.actualStart = row.actualStart ?? now;
      patch.status = 'in_progress';
      content = '施工首次签到';
      recordType = 'checkin';
    } else {
      if (!state.signIn && !row.checkinAt) throw new BadRequestException('请先完成签到');
      state.draft = body.draft;
      content = body.action === 'save' ? '保存施工执行资料（未提交）' : '保存当日进度';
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
        if (!doc.requirementsReady)
          throw new BadRequestException('施工清单逐项校验尚未接入，暂不能正式提交；可先保存资料');
        if (
          !body.draft.hiddenRecords.length ||
          body.draft.hiddenRecords.some(
            (record) =>
              !record.part.trim() ||
              !record.item.trim() ||
              !record.spec.trim() ||
              !record.quantity.trim() ||
              !Number.isFinite(Number(record.quantity)) ||
              Number(record.quantity) < 0,
          )
        )
          throw new BadRequestException('请补齐隐蔽工程随工记录表');
        const missing = doc.requirements
          .filter((rule) => (body.draft.files[rule.key]?.length ?? 0) < rule.min)
          .map((rule) => rule.label);
        if (doc.requirements.some((rule) => (body.draft.files[rule.key]?.length ?? 0) > rule.max))
          throw new BadRequestException('影像数量超出该项要求');
        if (missing.length) throw new BadRequestException('请补齐：' + missing.join('、'));
        state.submittedAt = now.toISOString();
        content = '完工影像提交';
        if (doc.needsCustomer) {
          state.customerToken = randomBytes(32).toString('hex');
          patch.status = 'pending_customer_acceptance';
          content += '，生成客户验收二维码';
        } else {
          state.completedAt = now.toISOString();
          Object.assign(patch, await this.nextNode(id));
        }
      }
    }
    await this.persist(row, state, patch, body.revision);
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
    await this.support.writeLog(id, 'construction_' + body.action, content, operatorId);
    return this.get(id);
  }
  private async nextNode(id: string): Promise<Partial<typeof ticket.$inferInsert>> {
    const fields = await this.fields.get(id);
    return fields.debugMode !== 'none'
      ? {
          currentNode: 'debugging',
          status: fields.values.subsystemIds.length ? 'pending_debugging' : 'pending_subsystem',
          handlerStaffId: fields.values.debugStaffId || null,
        }
      : ['offline_ours','none'].includes(fields.source.acceptanceRequirement??'')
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
      !state.submittedAt ||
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
      projectName: fields.projectName,
      receivedAt: state.customerReceivedAt,
    };
  }
  async confirmCustomer(id: string, token: string): Promise<CustomerAcceptanceView> {
    const { row, state } = await this.customerRow(id, token);
    if (state.customerReceivedAt) return this.customerView(id, token);
    if (row.status !== 'pending_customer_acceptance')
      throw new BadRequestException('当前不能确认客户验收');
    state.customerReceivedAt = new Date().toISOString();
    state.completedAt = state.customerReceivedAt;
    await this.persist(row, state, await this.nextNode(id), row.deliveryRevision ?? 0);
    // 客户身份由持有本次验收凭据证明，不伪造内部员工操作人。
    await this.support.writeLog(
      id,
      'construction_customer_acceptance',
      '客户扫码提交验收信息，施工执行完成',
      null,
    );
    return this.customerView(id, token);
  }
}
