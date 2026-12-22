import { BadRequestException, Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import { isParallelConstructionDebugging } from '@shared/delivery-source/debugging-execution';
import { DEBUG_PREPARATION_LABELS } from './debug-preparation';
import { LICENSE_PARK_CODE_WIDGET, LICENSE_EXTENSION_PARK_CODE_WIDGET } from '@shared/delivery-source/license-parkcode-backfill';
import { BaseRepository } from '../service-center/base.repository';
import { ids, text } from '../service-center/base-value';
import { buildTicketAudit, buildTransitionChanges } from '@shared/delivery-source/ticket-audit';
import { licenseApply, serviceProject, ticket, ticketExecRecord, ticketLog } from './legacy/database/schema';

type TicketRow = typeof ticket.$inferSelect;
type ReadStore = Pick<PostgresJsDatabase, 'select'>;
type PreparationStatus = 'pending_subsystem' | 'pending_debug_approval' | 'pending_debugging';
export interface DebugReadiness {
  ready: boolean;
  status: PreparationStatus;
  reason: string;
  reasons: string[];
  targets: { id: string; ready: boolean; reason: string }[];
  protected: boolean;
  preserved: boolean;
}
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const waitingStatuses = ['pending_subsystem', 'pending_debug_approval', 'pending_debugging', 'pending_accept', 'accepted', 'appointed', 'in_progress'];
const successful = new Set(['completed', 'already']);

function references(payload: unknown): string[] {
  const body = object(payload);
  const main = object(body.subsystem_ref);
  const extensions = array(body.extension_projects).map(item => object(object(item).subsystem_ref));
  return [main, ...extensions].filter(item => item.source === 'base' && /^rec[a-zA-Z0-9]+$/.test(String(item.id)))
    .map(item => 'base:' + String(item.id));
}

export function hasDebugExecution(payload: unknown): boolean {
  const state = object(object(payload).debugging);
  // 新版允许审批前打卡。单纯到访不能作为正式执行已开始的依据，旧快照仍沿用原保护规则。
  if (!Object.keys(state).length || object(payload).preExecution === true) return false;
  if (state.pendingDeparture || state.departedAt || state.receiptAt || state.returnPunch ||
    array(state.visits).length || array(state.done).some(task => task !== 'acceptance')) return true;
  if (object(payload).preparation === true) return false;
  const draft = object(state.draft);
  return Object.values(object(draft.values)).some(value => typeof value === 'string' && !!value.trim()) ||
    Object.entries(object(draft.files)).some(([key, files]) => key !== 'constructionInspection' && array(files).length > 0);
}

@Injectable()
export class DebugReadinessService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DebugReadinessService.name);
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private lastId = '';
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly base: BaseRepository,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.reconcileWaiting().catch(() => this.logger.warn('调试准备补偿失败，将按周期重试')), 300000);
    this.timer.unref();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  private async protected(row: TicketRow, store: ReadStore): Promise<boolean> {
    if (!waitingStatuses.includes(row.status)) return true;
    const records = await store.select({ payload: ticketExecRecord.executionPayload, kind: ticketExecRecord.recordType, node: ticketExecRecord.deliveryNode })
      .from(ticketExecRecord).where(and(eq(ticketExecRecord.ticketId, row.id), eq(ticketExecRecord.deliveryNode, 'debugging')));
    return records.some(record => hasDebugExecution(record.payload) ||
      (!object(record.payload).debugging && ['checkin', 'checkout', 'procedure'].includes(record.kind)));
  }

  async inspect(row: TicketRow, store: ReadStore = this.db): Promise<DebugReadiness> {
    const values = readDeliveryFieldValues(row.deliveryFields ?? {});
    const parallelConstruction = isParallelConstructionDebugging(
      row.currentNode,
      row.needConstruction,
      normalizeDebugMode(row.dispatchMode),
    );
    const targets: DebugReadiness['targets'] = [];
    const result = (ready: boolean, status: PreparationStatus, reason: string, protectedState = false): DebugReadiness =>
      ({ ready, status, reason, reasons: reason ? [reason] : [], targets, protected: protectedState, preserved: protectedState });
    if (row.ticketType !== 'delivery' || normalizeDebugMode(row.dispatchMode) !== 'onsite')
      return result(false, 'pending_subsystem', '本工单无需调试', true);
    if (row.currentNode !== 'debugging' && !parallelConstruction)
      return result(false, 'pending_debug_approval', row.currentNode === 'construction' ? '待施工完成后办理' : '尚未进入调试节点', true);
    if (await this.protected(row, store)) return result(true, 'pending_debugging', '', true);
    if (!row.projectId) return result(false, 'pending_subsystem', '请先关联项目');
    const selected = [...new Set(values.subsystemIds)];
    if (!selected.length) return result(false, 'pending_subsystem', '请先关联子系统');
    if (!values.operatorInfo.trim()) return result(false, 'pending_subsystem', '请填写' + DEBUG_PREPARATION_LABELS.operatorInfo);
    if (row.needConstruction && !parallelConstruction && !object(row.constructionExecution).completedAt)
      return result(false, 'pending_debug_approval', '待施工完成后办理');
    const applications = await store.select().from(licenseApply).where(sql`
      ${licenseApply.applyPayload} IS NOT NULL AND (
        ${licenseApply.applyPayload}->'subsystem_ref'->>'id' IN (${sql.join(selected.map(id => sql`${id.slice(5)}`), sql`,`)})
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(${licenseApply.applyPayload}->'extension_projects') = 'array' THEN ${licenseApply.applyPayload}->'extension_projects' ELSE '[]'::jsonb END) extension
          WHERE extension->'subsystem_ref'->>'id' IN (${sql.join(selected.map(id => sql`${id.slice(5)}`), sql`,`)}))
      )`).orderBy(desc(licenseApply.createdAt), desc(licenseApply.id));
    const [project] = await store.select().from(serviceProject).where(eq(serviceProject.id, row.projectId)).limit(1);
    const source = project?.source?.match(/^target_base:(rec[a-zA-Z0-9]+)$/)?.[1];
    const number = project?.projectNo?.match(/^BASE-(rec[a-zA-Z0-9]+)$/)?.[1];
    const expectedProject = source && number && source !== number ? '' : source || number || '';
    if (!expectedProject) return result(false, 'pending_debug_approval', '工单项目缺少可核实的正式映射');
    let formal: Awaited<ReturnType<BaseRepository['batchGet']>> = [];
    try { formal = await this.base.batchGet('subsystems', selected.filter(id => id.startsWith('base:')).map(id => id.slice(5))); }
    catch { return result(false, 'pending_debug_approval', '正式子系统编码读取失败，请稍后重试'); }
    for (const id of selected) {
      let reason = '';
      if (!id.startsWith('base:')) reason = '历史子系统缺少正式审批回填依据';
      const target = formal.find(item => 'base:' + item.record_id === id);
      const official = target ? text(target.fields['业务系统parkcode']).trim() : '';
      if (!reason && (!target || !official)) reason = '正式ParkCode尚未回填';
      const application = applications.find(item => references(item.applyPayload).includes(id));
      const payload = object(application?.applyPayload), backfill = object(payload.parkcode_backfill);
      if (!reason && (!application || application.feishuStatus !== 'APPROVED' || application.applyStatus === 6))
        reason = '等待当前软件授权审批通过';
      if (!reason && (backfill.version !== 1 || !application?.feishuInstanceCode || backfill.instanceCode !== application.feishuInstanceCode || backfill.approvalStatus !== 'APPROVED'))
        reason = '当前审批实例尚未确认正式回填';
      const source = object(payload.subsystem_ref).id === id.slice(5) ? 'main' : 'extension';
      const extensionIndex = array(payload.extension_projects).findIndex(item => object(object(item).subsystem_ref).id === id.slice(5));
      const submitted = source === 'main' ? payload : object(array(payload.extension_projects)[extensionIndex]);
      const targetReference = object(submitted.subsystem_ref);
      if (!reason && (submitted.subsystem_id !== id.slice(5) || targetReference.source !== 'base' ||
        array(targetReference.projectIds).length !== 1 || array(targetReference.projectIds)[0] !== expectedProject))
        reason = '审批原目标与工单正式子系统不一致';
      const evidence = array(backfill.results).map(object).find(item => item.targetId === id.slice(5));
      if (!reason && (!evidence || !successful.has(String(evidence.status)) ||
        evidence.source !== source || evidence.rowIndex !== (source === 'main' ? null : extensionIndex) ||
        object(evidence.evidence).widgetId !== (source === 'main' ? LICENSE_PARK_CODE_WIDGET : LICENSE_EXTENSION_PARK_CODE_WIDGET) ||
        object(evidence.evidence).instanceCode !== application?.feishuInstanceCode))
        reason = '审批已通过，等待正式ParkCode回填成功';
      if (!reason && (evidence?.officialCode !== official || evidence?.approvedCode !== official))
        reason = '正式ParkCode与审批回填结果不一致，请核实';
      if (!reason && target && (target.fields['演示数据'] === true || ids(target.fields['所属项目']).length !== 1 || ids(target.fields['所属项目'])[0] !== expectedProject))
        reason = '正式子系统项目归属待核实';
      targets.push({ id, ready: !reason, reason });
    }
    const missing = targets.filter(item => !item.ready);
    return missing.length
      ? result(false, 'pending_debug_approval', missing.map(item => {
        const formalTarget = formal.find(target => 'base:' + target.record_id === item.id);
        const label = formalTarget ? (text(formalTarget.fields['子系统名称']).trim() || text(formalTarget.fields['业务系统名称']).trim()) : '';
        return `${label || `关联子系统第${selected.indexOf(item.id) + 1}项`}：${item.reason}`;
      }).join('；'))
      : result(true, 'pending_debugging', '');
  }

  async requireReady(row: TicketRow) {
    const readiness = await this.inspect(row);
    if (!readiness.ready) throw new BadRequestException(readiness.reason);
    return readiness;
  }

  async preparationStatus(row: TicketRow): Promise<PreparationStatus> {
    return (await this.inspect(row)).status;
  }

  async reconcileTicket(id: string): Promise<void> {
    const [row] = await this.db.select().from(ticket).where(eq(ticket.id, id)).limit(1);
    if (!row || row.currentNode !== 'debugging' || !waitingStatuses.includes(row.status)) return;
    const readiness = await this.inspect(row);
    if (readiness.protected || readiness.status === row.status) return;
    await this.db.transaction(async transaction => {
      const [current] = await transaction.select().from(ticket).where(eq(ticket.id, id)).limit(1).for('update');
      if (!current || current.deliveryRevision !== row.deliveryRevision || current.status !== row.status ||
        current.currentNode !== 'debugging') return;
      const confirmed = await this.inspect(current, transaction);
      if (confirmed.protected || confirmed.status === current.status) return;
      const updated = await transaction.update(ticket).set({
        status: confirmed.status, deliveryRevision: (row.deliveryRevision ?? 0) + 1, updatedAt: new Date(),
      }).where(and(eq(ticket.id, id), eq(ticket.currentNode, 'debugging'), eq(ticket.status, row.status),
        sql`COALESCE(${ticket.deliveryRevision},0) = ${row.deliveryRevision ?? 0}`)).returning({ id: ticket.id });
      if (!updated.length) return;
      const readinessText = confirmed.ready ? '软件授权审批通过且正式ParkCode回填成功，进入待调试' : confirmed.reason;
      const readinessTransition = buildTransitionChanges(current, { status: confirmed.status }, 'delivery');
      await transaction.insert(ticketLog).values({
        ticketId: id, action: 'debug_readiness', operator: null,
        content: readinessTransition.length ? buildTicketAudit(readinessText, readinessTransition) : readinessText,
      });
    });
  }

  async reconcileTargets(targetIds: string[]): Promise<void> {
    const selected = [...new Set(targetIds.filter(id => /^rec[a-zA-Z0-9]+$/.test(id)).map(id => 'base:' + id))];
    if (!selected.length) return;
    const rows = await this.db.select({ id: ticket.id }).from(ticket).where(and(
      eq(ticket.ticketType, 'delivery'), eq(ticket.currentNode, 'debugging'), inArray(ticket.status, waitingStatuses),
      sql`${ticket.deliveryFields}->'subsystemIds' ?| ARRAY[${sql.join(selected.map(id => sql`${id}`), sql`,`) }]::text[]`,
    ));
    for (const row of rows) {
      try { await this.reconcileTicket(row.id); }
      catch { this.logger.warn(`审批已回填，工单${row.id}将在准备补偿时重试`); }
    }
  }

  async reconcileWaiting(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const rows = await this.db.select({ id: ticket.id }).from(ticket)
        .where(and(eq(ticket.ticketType, 'delivery'), eq(ticket.currentNode, 'debugging'), inArray(ticket.status, waitingStatuses),
          this.lastId ? gt(ticket.id, this.lastId) : undefined))
        .orderBy(ticket.id).limit(100);
      this.lastId = rows.at(-1)?.id ?? '';
      for (const row of rows) {
        try { await this.reconcileTicket(row.id); }
        catch { this.logger.warn(`调试准备核对失败，工单${row.id}将重试`); }
      }
    } finally { this.running = false; }
  }
}
