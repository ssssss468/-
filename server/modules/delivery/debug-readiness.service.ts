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
type DebuggingExecutionRecord = { payload: unknown; kind: string | null; node: string | null };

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

  private protectedByRecords(row: TicketRow, records: DebuggingExecutionRecord[]): boolean {
    if (!waitingStatuses.includes(row.status)) return true;
    return records.some(record => hasDebugExecution(record.payload) ||
      (!object(record.payload).debugging && ['checkin', 'checkout', 'procedure'].includes(record.kind ?? '')));
  }

  /** 批量投影调试准备状态：调试执行记录、软件授权申请、项目映射与正式子系统各查一次。 */
  async inspectMany(rows: TicketRow[], store: ReadStore = this.db): Promise<Map<string, DebugReadiness>> {
    const views = new Map<string, DebugReadiness>();
    const result = (ready: boolean, status: PreparationStatus, reason: string, targets: DebugReadiness['targets'], protectedState = false): DebugReadiness =>
      ({ ready, status, reason, reasons: reason ? [reason] : [], targets, protected: protectedState, preserved: protectedState });
    const pending: { row: TicketRow; parallel: boolean }[] = [];
    for (const row of rows) {
      if (row.ticketType !== 'delivery' || normalizeDebugMode(row.dispatchMode) !== 'onsite') {
        views.set(row.id, result(false, 'pending_subsystem', '本工单无需调试', [], true));
        continue;
      }
      const parallelConstruction = isParallelConstructionDebugging(
        row.currentNode,
        row.needConstruction,
        normalizeDebugMode(row.dispatchMode),
      );
      if (row.currentNode !== 'debugging' && !parallelConstruction) {
        views.set(row.id, result(false, 'pending_debug_approval', row.currentNode === 'construction' ? '待施工完成后办理' : '尚未进入调试节点', [], true));
        continue;
      }
      pending.push({ row, parallel: parallelConstruction });
    }
    if (!pending.length) return views;
    const ticketIds = [...new Set(pending.map(item => item.row.id))];
    const waitingIds = [...new Set(pending.filter(item => waitingStatuses.includes(item.row.status)).map(item => item.row.id))];
    const records = waitingIds.length
      ? await store.select({
          ticketId: ticketExecRecord.ticketId,
          payload: ticketExecRecord.executionPayload,
          kind: ticketExecRecord.recordType,
          node: ticketExecRecord.deliveryNode,
        }).from(ticketExecRecord).where(and(inArray(ticketExecRecord.ticketId, waitingIds), eq(ticketExecRecord.deliveryNode, 'debugging')))
      : [];
    const recordsByTicket = new Map<string, DebuggingExecutionRecord[]>();
    for (const record of records) {
      const recordTicketId = record.ticketId || (ticketIds.length === 1 ? ticketIds[0] : '');
      if (!recordTicketId) continue;
      const list = recordsByTicket.get(recordTicketId) ?? [];
      list.push({ payload: record.payload, kind: record.kind, node: record.node });
      recordsByTicket.set(recordTicketId, list);
    }
    const needChecks: { row: TicketRow; selected: string[] }[] = [];
    for (const { row, parallel } of pending) {
      if (this.protectedByRecords(row, recordsByTicket.get(row.id) ?? [])) {
        views.set(row.id, result(true, 'pending_debugging', '', [], true));
        continue;
      }
      if (!row.projectId) {
        views.set(row.id, result(false, 'pending_subsystem', '请先关联项目', []));
        continue;
      }
      const values = readDeliveryFieldValues(row.deliveryFields ?? {});
      const selected = [...new Set(values.subsystemIds)];
      if (!selected.length) {
        views.set(row.id, result(false, 'pending_subsystem', '请先关联子系统', []));
        continue;
      }
      if (!values.operatorInfo.trim()) {
        views.set(row.id, result(false, 'pending_subsystem', '请填写' + DEBUG_PREPARATION_LABELS.operatorInfo, []));
        continue;
      }
      if (row.needConstruction && !parallel && !object(row.constructionExecution).completedAt) {
        views.set(row.id, result(false, 'pending_debug_approval', '待施工完成后办理', []));
        continue;
      }
      needChecks.push({ row, selected });
    }
    if (!needChecks.length) return views;
    const subsystemIds = [...new Set(needChecks.flatMap(item => item.selected).map(id => id.slice(5)))];
    const projectIds = [...new Set(needChecks.map(item => item.row.projectId).filter((id): id is string => !!id))];
    const [applications, projectRows] = await Promise.all([
      subsystemIds.length
        ? store.select().from(licenseApply).where(sql`
            ${licenseApply.applyPayload} IS NOT NULL AND (
              ${licenseApply.applyPayload}->'subsystem_ref'->>'id' IN (${sql.join(subsystemIds.map(id => sql`${id}`), sql`,`)})
              OR EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(${licenseApply.applyPayload}->'extension_projects') = 'array' THEN ${licenseApply.applyPayload}->'extension_projects' ELSE '[]'::jsonb END) extension
                WHERE extension->'subsystem_ref'->>'id' IN (${sql.join(subsystemIds.map(id => sql`${id}`), sql`,`)}))
            )`).orderBy(desc(licenseApply.createdAt), desc(licenseApply.id))
        : Promise.resolve([] as (typeof licenseApply.$inferSelect)[]),
      projectIds.length
        ? store.select().from(serviceProject).where(inArray(serviceProject.id, projectIds))
        : Promise.resolve([] as (typeof serviceProject.$inferSelect)[]),
    ]);
    const projectById = new Map(projectRows.map(project => [project.id, project]));
    const formalIds = [...new Set(needChecks.flatMap(item => item.selected)
      .filter(id => id.startsWith('base:')).map(id => id.slice(5)))];
    let formal: Awaited<ReturnType<BaseRepository['batchGet']>> = [];
    let formalFailed = false;
    if (formalIds.length) {
      try { formal = await this.base.batchGet('subsystems', formalIds); }
      catch { formalFailed = true; }
    }
    for (const { row, selected } of needChecks) {
      if (formalFailed && selected.some(id => id.startsWith('base:'))) {
        views.set(row.id, result(false, 'pending_debug_approval', '正式子系统编码读取失败，请稍后重试', []));
        continue;
      }
      const project = projectById.get(row.projectId ?? '');
      const source = project?.source?.match(/^target_base:(rec[a-zA-Z0-9]+)$/)?.[1];
      const number = project?.projectNo?.match(/^BASE-(rec[a-zA-Z0-9]+)$/)?.[1];
      const expectedProject = source && number && source !== number ? '' : source || number || '';
      if (!expectedProject) {
        views.set(row.id, result(false, 'pending_debug_approval', '工单项目缺少可核实的正式映射', []));
        continue;
      }
      const targets: DebugReadiness['targets'] = [];
      for (const id of selected) {
        let reason = '';
        const application = applications.find(item => references(item.applyPayload).includes(id));
        if (!id.startsWith('base:')) reason = '历史子系统缺少正式审批回填依据';
        else if (!application) reason = '请先发起软件授权';
        const target = formal.find(item => 'base:' + item.record_id === id);
        const official = target ? text(target.fields['业务系统parkcode']).trim() : '';
        if (!reason && (!target || !official)) reason = '正式ParkCode尚未回填';
        const payload = object(application?.applyPayload), backfill = object(payload.parkcode_backfill);
        if (!reason && (!application || application.feishuStatus !== 'APPROVED' || application.applyStatus === 6))
          reason = '等待当前软件授权审批通过';
        if (!reason && (backfill.version !== 1 || !application?.feishuInstanceCode || backfill.instanceCode !== application.feishuInstanceCode || backfill.approvalStatus !== 'APPROVED'))
          reason = '当前审批实例尚未确认正式回填';
        const sourceKind = object(payload.subsystem_ref).id === id.slice(5) ? 'main' : 'extension';
        const extensionIndex = array(payload.extension_projects).findIndex(item => object(object(item).subsystem_ref).id === id.slice(5));
        const submitted = sourceKind === 'main' ? payload : object(array(payload.extension_projects)[extensionIndex]);
        const targetReference = object(submitted.subsystem_ref);
        if (!reason && (submitted.subsystem_id !== id.slice(5) || targetReference.source !== 'base' ||
          array(targetReference.projectIds).length !== 1 || array(targetReference.projectIds)[0] !== expectedProject))
          reason = '审批原目标与工单正式子系统不一致';
        const evidence = array(backfill.results).map(object).find(item => item.targetId === id.slice(5));
        if (!reason && (!evidence || !successful.has(String(evidence.status)) ||
          evidence.source !== sourceKind || evidence.rowIndex !== (sourceKind === 'main' ? null : extensionIndex) ||
          object(evidence.evidence).widgetId !== (sourceKind === 'main' ? LICENSE_PARK_CODE_WIDGET : LICENSE_EXTENSION_PARK_CODE_WIDGET) ||
          object(evidence.evidence).instanceCode !== application?.feishuInstanceCode))
          reason = '审批已通过，等待正式ParkCode回填成功';
        if (!reason && (evidence?.officialCode !== official || evidence?.approvedCode !== official))
          reason = '正式ParkCode与审批回填结果不一致，请核实';
        if (!reason && target && (target.fields['演示数据'] === true || ids(target.fields['所属项目']).length !== 1 || ids(target.fields['所属项目'])[0] !== expectedProject))
          reason = '正式子系统项目归属待核实';
        targets.push({ id, ready: !reason, reason });
      }
      const missing = targets.filter(item => !item.ready);
      const initiated = selected.some(id =>
        applications.some(item => references(item.applyPayload).includes(id)),
      );
      views.set(row.id, missing.length
        ? result(false, initiated ? 'pending_debug_approval' : 'pending_subsystem', missing.map(item => {
          const formalTarget = formal.find(target => 'base:' + target.record_id === item.id);
          const label = formalTarget ? (text(formalTarget.fields['子系统名称']).trim() || text(formalTarget.fields['业务系统名称']).trim()) : '';
          return `${label || `关联子系统第${selected.indexOf(item.id) + 1}项`}：${item.reason}`;
        }).join('；'), targets)
        : result(true, 'pending_debugging', '', targets));
    }
    return views;
  }

  async inspect(row: TicketRow, store: ReadStore = this.db): Promise<DebugReadiness> {
    const views = await this.inspectMany([row], store);
    const view = views.get(row.id);
    if (view) return view;
    return { ready: false, status: 'pending_subsystem', reason: '本工单无需调试', reasons: ['本工单无需调试'], targets: [], protected: true, preserved: true };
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
