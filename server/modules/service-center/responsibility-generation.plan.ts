import { createHash } from 'node:crypto';
import type {
  ResponsibilityClause,
  ResponsibilitySourceEvent,
  ResponsibilityGenerationPlan,
} from '@shared/api.interface';

function validDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value;
}

/** Inclusive calendar-month period; clamp a missing anniversary to month end. */
export function responsibilityEnd(start: string, months: number): string {
  if (!validDay(start) || !Number.isSafeInteger(months) || months < 1 || months > 1200)
    throw new Error('服务周期或开始日期无效');
  const day: Date = new Date(start + 'T00:00:00Z');
  const target: Date = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + months, 1));
  const last: number = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  if (day.getUTCDate() > last) target.setUTCDate(last);
  else target.setUTCDate(day.getUTCDate() - 1);
  return target.toISOString().slice(0, 10);
}

/** Pure plan only: source adapters must persist with an atomic unique key before enabling production writes. */
export function planResponsibility(
  clause: ResponsibilityClause,
  event: ResponsibilitySourceEvent,
): ResponsibilityGenerationPlan {
  if (!clause.verified || !clause.active || !event.verified)
    throw new Error('仅已核实且有效的条款和真实业务事件可生成责任');
  if (!clause.contractNo.trim() || clause.contractNo !== event.contractNo)
    throw new Error('事件与条款必须属于同一份合同');
  if (clause.trigger !== event.type) throw new Error('事件不符合合同约定的起算条件');
  if (![clause.id, clause.version, clause.evidence, clause.scope, event.system,
    event.eventId, event.batchId, event.evidence].every((v: string) => Boolean(v.trim())))
    throw new Error('缺少条款版本、范围、批次或事件凭据');
  if (clause.type === '设备质保' && clause.startBasis === '确认未约定采用兜底'
    && clause.trigger !== '设备发货') throw new Error('未约定质保起算时须按设备发货事件');
  if (!validDay(event.occurredOn)) throw new Error('实际事件日期无效');
  const start: string = clause.trigger === '约定日期' ? clause.fixedStart || '' : event.occurredOn;
  if (!validDay(start)) throw new Error('缺少约定开始日期');
  const end: string = clause.fixedEnd || (clause.periodMonths
    ? responsibilityEnd(start, clause.periodMonths) : '');
  if (!validDay(end) || end < start) throw new Error('服务周期未明确或结束日期无效');
  // Version/date/event notification ID changes must not duplicate the same obligation for the same batch.
  const key: string = createHash('sha256').update(JSON.stringify([
    clause.contractNo, clause.id, event.system, event.batchId,
  ])).digest('hex');
  return {
    key, contractNo: clause.contractNo, clauseId: clause.id, clauseVersion: clause.version,
    batchId: event.batchId, start, end, snapshot: JSON.stringify(clause),
  };
}
