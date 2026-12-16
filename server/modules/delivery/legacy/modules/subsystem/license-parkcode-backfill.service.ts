import { Inject, Injectable, Optional, BadRequestException, Logger } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, sql } from 'drizzle-orm';
import { BaseRepository } from '../../../../service-center/base.repository';
import { text } from '../../../../service-center/base-value';
import { licenseApply, licenseFlowLog } from '../../database/schema';
import { DebugReadinessService } from '../../../debug-readiness.service';
import {
  LICENSE_EXTENSION_PARK_CODE_WIDGET,
  LICENSE_EXTENSION_WIDGET,
  LICENSE_PARK_CODE_WIDGET,
  type LicenseParkCodeBackfillState,
  type LicenseParkCodeTargetResult,
} from '@shared/delivery-source/license-parkcode-backfill';

type LicenseRow = typeof licenseApply.$inferSelect;
type BackfillStore = Pick<PostgresJsDatabase, 'select' | 'update' | 'insert'>;

interface ApprovalFormWidget {
  id?: unknown;
  name?: unknown;
  value?: unknown;
}

interface BaseTarget {
  targetId: string;
  source: 'main' | 'extension';
  rowIndex: number | null;
  submittedCode: string;
  name: string;
  widgetId: string;
  projectId: string;
}

const PLACEHOLDER_CODES = new Set(['', '无', '暂无', '未生成', '-', '—']);

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

const code = (value: unknown): string => typeof value === 'string' ? value.trim() : '';

function normalizedPayload(row: LicenseRow): Record<string, unknown> {
  return record(row.applyPayload);
}

function baseReference(value: unknown): string {
  const reference = record(value);
  const id = code(reference.id);
  return reference.source === 'base' && /^rec[a-zA-Z0-9]+$/.test(id) ? id : '';
}

function targetFromPayload(payload: Record<string, unknown>, source: BaseTarget['source']): BaseTarget | null {
  const targetId = baseReference(payload.subsystem_ref);
  if (!targetId || payload.subsystem_id !== targetId) return null;
  return {
    targetId,
    source,
    rowIndex: null,
    submittedCode: code(payload.park_code),
    name: code(payload.pro_name),
    widgetId: source === 'main' ? LICENSE_PARK_CODE_WIDGET : LICENSE_EXTENSION_PARK_CODE_WIDGET,
    projectId: Array.isArray(record(payload.subsystem_ref).projectIds) &&
      (record(payload.subsystem_ref).projectIds as unknown[]).length === 1
      ? code((record(payload.subsystem_ref).projectIds as unknown[])[0]) : '',
  };
}

function widgetValue(widgets: unknown, id: string): unknown {
  if (!Array.isArray(widgets)) return undefined;
  return widgets.map(record).find(widget => widget.id === id)?.value;
}

function extensionRows(widgets: unknown): Array<Array<Record<string, unknown>>> {
  const rows = widgetValue(widgets, LICENSE_EXTENSION_WIDGET);
  return Array.isArray(rows) ? rows.map(row => Array.isArray(row) ? row.map(record) : []) : [];
}

function extensionChild(row: Array<Record<string, unknown>> = [], _name: string, id: string): string {
  return code(row.find(child => child.id === id)?.value);
}

@Injectable()
export class LicenseParkCodeBackfillService {
  private readonly logger = new Logger(LicenseParkCodeBackfillService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    @Optional() private readonly base?: BaseRepository,
    @Optional() private readonly readiness?: DebugReadinessService,
  ) {}

  state(row: Pick<LicenseRow, 'applyPayload' | 'feishuInstanceCode'>): LicenseParkCodeBackfillState | null {
    const state = record(record(row.applyPayload).parkcode_backfill) as unknown as LicenseParkCodeBackfillState;
    return state?.version === 1 && state.instanceCode === row.feishuInstanceCode ? state : null;
  }

  requiresAutomaticWork(row: Pick<LicenseRow, 'applyPayload' | 'feishuInstanceCode' | 'feishuStatus'>): boolean {
    return row.feishuStatus === 'APPROVED' && ['in_progress', 'failed', 'partial'].includes(
      this.state(row)?.status ?? 'in_progress',
    );
  }

  async processApproved(row: LicenseRow, form: unknown): Promise<LicenseParkCodeBackfillState> {
    const state = await this.db.transaction(async transaction => {
      const [current] = await transaction.select().from(licenseApply)
        .where(eq(licenseApply.id, row.id)).limit(1).for('update');
      if (!current || current.feishuStatus !== 'APPROVED' || current.applyStatus === 6 ||
        current.feishuInstanceCode !== row.feishuInstanceCode)
        throw new BadRequestException('授权申请已切换审批实例，未写入正式子系统');
      // Serialize approved applications for a shared target, across workers.
      const ids = [...new Set(this.targets(normalizedPayload(current)).map(target => target.targetId))].sort();
      for (const id of ids) await transaction.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${'license-parkcode-target:' + id}))::text AS locked`,
      );
      return this.processLocked(current, form, transaction);
    });
    try { await this.readiness?.reconcileTargets(state.results.filter(result => ['completed', 'already'].includes(result.status)).map(result => result.targetId)); }
    catch { this.logger.warn('ParkCode已回填，调试准备状态将由补偿任务重试'); }
    return state;
  }

  private async processLocked(row: LicenseRow, form: unknown, store: BackfillStore): Promise<LicenseParkCodeBackfillState> {
    const instanceCode = row.feishuInstanceCode ?? '';
    const payload = normalizedPayload(row);
    const targets = this.targets(payload);
    if (!instanceCode || !targets.length) {
      return this.persist(store, row, this.blocked(row, instanceCode, '授权申请缺少可核实的正式子系统目标'));
    }
    let widgets: unknown;
    try {
      widgets = typeof form === 'string' ? JSON.parse(form) : form;
    } catch {
      return this.persist(store, row, this.failed(row, instanceCode, targets, '审批表单格式无效，已保留原值'));
    }
    if (!Array.isArray(widgets)) {
      return this.persist(store, row, this.failed(row, instanceCode, targets, '审批表单缺少控件数据，已保留原值'));
    }
    const previousState = this.state(row);
    const previousTargets = new Map(previousState?.results?.map(result => [result.targetId, result]) ?? []);
    const rows = extensionRows(widgets);
    const results: LicenseParkCodeTargetResult[] = [];
    const extensionTargets = targets.filter(target => target.source === 'extension');
    const rowMismatch = extensionTargets.length > 0 && (
      rows.length !== extensionTargets.length ||
      extensionTargets.some((target, index) => extensionChild(rows[index], '项目名称', 'widget17472172934980001') !== target.name)
    );
    for (const target of targets) {
      const approvedCode = target.source === 'main'
        ? code(widgetValue(widgets, target.widgetId))
        : rowMismatch ? '' : extensionChild(rows[target.rowIndex ?? -1] ?? [], '车场编码', LICENSE_EXTENSION_PARK_CODE_WIDGET);
      const result = await this.writeTarget(row, target, approvedCode, target.source === 'extension' && rowMismatch);
      result.previousOfficialCode = previousTargets.get(target.targetId)?.previousOfficialCode ?? result.previousOfficialCode;
      results.push(result);
    }
    const state = this.summarize(row, instanceCode, previousState, results);
    const main = results.find(result => result.source === 'main');
    return this.persist(store, row, state, main?.officialCode || '');
  }

  private targets(payload: Record<string, unknown>): BaseTarget[] {
    const main = targetFromPayload(payload, 'main');
    if (!main) return [];
    const rows = Array.isArray(payload.extension_projects) ? payload.extension_projects : [];
    const seen = new Set([main.targetId]);
    const extensions = rows.map((value, index) => {
      const target = targetFromPayload(record(value), 'extension');
      if (!target || seen.has(target.targetId)) return {
        targetId: 'invalid-extension-' + index, source: 'extension' as const,
        rowIndex: index, submittedCode: '', name: code(record(value).pro_name),
        widgetId: LICENSE_EXTENSION_PARK_CODE_WIDGET, projectId: '',
      };
      seen.add(target.targetId);
      return { ...target, rowIndex: index };
    });
    return [main, ...extensions];
  }

  private async writeTarget(
    row: LicenseRow,
    target: BaseTarget,
    approvedCode: string,
    rowMismatch: boolean,
  ): Promise<LicenseParkCodeTargetResult> {
    const base = {
      targetId: target.targetId,
      source: target.source,
      rowIndex: target.rowIndex,
      submittedCode: target.submittedCode,
      approvedCode,
      previousOfficialCode: '',
      officialCode: '',
      updatedAt: new Date().toISOString(),
      evidence: { instanceCode: row.feishuInstanceCode ?? '', widgetId: target.widgetId },
    };
    if (!this.base) return { ...base, status: 'failed', message: '正式子系统写入服务未配置', officialCode: '' };
    if (rowMismatch) return {
      ...base, status: 'invalid_target', message: '审批延期行与提交时的目标不一致，不能回填', officialCode: '',
    };
    if (PLACEHOLDER_CODES.has(approvedCode)) return {
      ...base, status: 'missing', message: '审批中未取得有效车场编码，不能写入占位值', officialCode: '',
    };
    if (/[\s\u0000-\u001f\u3400-\u9fff]/u.test(approvedCode)) return {
      ...base, status: 'missing', message: '审批编码含空白、控制字符或项目名称，请核实审批字段', officialCode: '',
    };
    if (!target.projectId) return {
      ...base, status: 'invalid_target', message: '申请缺少明确正式项目引用，不能自动回填', officialCode: '',
    };
    try {
      const result = await this.base.writeApprovedSubsystemParkCode(target.targetId, approvedCode, {
        projectId: target.projectId, name: target.name,
      });
      const status = result.result === 'conflict' ? 'conflict' : result.result === 'already' ? 'already' : 'completed';
      return {
        ...base,
        previousOfficialCode: result.previous,
        officialCode: status === 'conflict' ? result.previous : approvedCode,
        status,
        message: status === 'conflict'
          ? `正式档案已有不同编码（${result.previous}），未自动覆盖`
          : status === 'already' ? '正式档案编码与审批编码已一致' : '正式档案已写入并回读成功',
      };
    } catch (error) {
      this.logger.warn(`回填正式子系统ParkCode失败：target=${target.targetId} apply=${row.id}`);
      return {
        ...base, status: 'failed',
        message: error instanceof BadRequestException ? error.message : '正式子系统写入或回读未确认，将重试核对实际结果',
        officialCode: '',
      };
    }
  }

  private blocked(
    row: LicenseRow, instanceCode: string, message: string,
  ): LicenseParkCodeBackfillState {
    return {
      version: 1, instanceCode, approvalStatus: 'APPROVED', status: 'blocked',
      results: [], attempts: (this.state(row)?.attempts ?? 0) + 1,
      lastAttemptAt: new Date().toISOString(), completedAt: null, message,
    };
  }

  private failed(
    row: LicenseRow, instanceCode: string, targets: BaseTarget[], message: string,
  ): LicenseParkCodeBackfillState {
    const now = new Date().toISOString();
    const previous = new Map((this.state(row)?.results ?? []).map(result => [result.targetId, result]));
    return {
      version: 1, instanceCode, approvalStatus: 'APPROVED', status: 'failed',
      results: targets.map(target => ({
        targetId: target.targetId, source: target.source, rowIndex: target.rowIndex,
        submittedCode: target.submittedCode, approvedCode: '', previousOfficialCode: '',
        officialCode: '', status: 'failed', message,
        updatedAt: now, evidence: { instanceCode, widgetId: target.widgetId },
      })).map(result => ({ ...previous.get(result.targetId), ...result })) as LicenseParkCodeTargetResult[],
      attempts: (this.state(row)?.attempts ?? 0) + 1,
      lastAttemptAt: now, completedAt: null, message,
    };
  }

  private summarize(
    row: LicenseRow,
    instanceCode: string,
    previous: LicenseParkCodeBackfillState | null,
    results: LicenseParkCodeTargetResult[],
  ): LicenseParkCodeBackfillState {
    const now = new Date().toISOString();
    const successful = results.filter(result => ['completed', 'already'].includes(result.status));
    let status: LicenseParkCodeBackfillState['status'] = 'completed';
    if (!results.length) status = 'blocked';
    else if (results.some(result => result.status === 'conflict')) status = 'conflict';
    else if (results.some(result => result.status === 'invalid_target')) status = 'blocked';
    else if (results.some(result => result.status === 'failed')) status = successful.length ? 'partial' : 'failed';
    else if (results.some(result => result.status === 'missing')) status = successful.length ? 'partial' : 'missing';
    if (results.some(result => result.status === 'conflict' || result.status === 'invalid_target') && successful.length)
      status = 'partial';
    return {
      version: 1, instanceCode, approvalStatus: 'APPROVED', status,
      results, attempts: (previous?.attempts ?? 0) + 1,
      lastAttemptAt: now, completedAt: status === 'completed' ? previous?.completedAt ?? now : null,
      message: status === 'completed'
        ? '审批编码已写入正式子系统并回读成功'
        : results.map(result => `${result.source === 'main' ? '主子系统' : `延期第${(result.rowIndex ?? 0) + 1}项`}：${result.message}`).join('；'),
    };
  }

  private async persist(
    transaction: BackfillStore,
    row: LicenseRow,
    state: LicenseParkCodeBackfillState,
    currentParkCode = '',
  ): Promise<LicenseParkCodeBackfillState> {
    const now = new Date();
      const [current] = await transaction.select().from(licenseApply)
        .where(eq(licenseApply.id, row.id)).limit(1);
      if (!current || current.feishuInstanceCode !== row.feishuInstanceCode ||
        current.feishuStatus !== 'APPROVED') throw new BadRequestException('授权申请已切换审批实例');
      const payload = record(current.applyPayload);
      const previousState = this.state(current);
      const patch: Partial<typeof licenseApply.$inferInsert> = {
        applyPayload: { ...payload, parkcode_backfill: state },
        updatedAt: now,
      };
      if (currentParkCode) patch.parkCode = currentParkCode;
      const updated = await transaction.update(licenseApply).set(patch).where(and(
        eq(licenseApply.id, row.id),
        eq(licenseApply.feishuInstanceCode, row.feishuInstanceCode),
        eq(licenseApply.feishuStatus, 'APPROVED'),
      )).returning({ id: licenseApply.id });
      if (!updated.length) throw new BadRequestException('授权申请状态已变化，ParkCode结果未写入');
      const targetsChanged = JSON.stringify(previousState?.results?.map(result => [
        result.targetId, result.approvedCode, result.officialCode,
        ['completed', 'already'].includes(result.status) ? 'success' : result.status,
      ])) !== JSON.stringify(state.results.map(result => [
        result.targetId, result.approvedCode, result.officialCode,
        ['completed', 'already'].includes(result.status) ? 'success' : result.status,
      ]));
      if (previousState?.status !== state.status || targetsChanged) {
        await transaction.insert(licenseFlowLog).values({
          applyId: row.id,
          action: 'parkcode_' + state.status,
          nodeName: 'ParkCode自动回填',
          operatorName: '艾服务系统',
          opinion: state.message,
        });
      }
      return state;
  }
}
