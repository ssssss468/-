import { createHash } from 'node:crypto';
import type { ContractOutboundChange, ExtractedServiceTerms, FieldValue } from '@shared/api.interface';
import { text, type BaseRow } from '../service-center/base-value';
import { responsibilityEnd } from '../service-center/responsibility-generation.plan';

export const fingerprint = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function requestToken(value: string): string {
  const h = fingerprint(value);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
export function validateTerms(input: unknown): ExtractedServiceTerms {
  if (!input || typeof input !== 'object') throw new Error('提取结果不是结构化对象');
  const r = input as Record<string, unknown>;
  const strings = ['contractType','serviceType','startEvent','startRule','periodText','scope','serviceMode','servicePackage',
    'feeBoundary','responseRequirements','inspectionRequirements','exclusions','evidence','uncertainties'];
  if (strings.some((k) => typeof r[k] !== 'string' || String(r[k]).length > 30000)
    || typeof r.complete !== 'boolean' || typeof r.periodMonths !== 'number'
    || !Number.isSafeInteger(r.periodMonths) || r.periodMonths < 0 || r.periodMonths > 1200)
    throw new Error('提取结果字段不完整或期限不合法');
  return r as unknown as ExtractedServiceTerms;
}
export function clauseValues(contractNo: string, terms: ExtractedServiceTerms, version: string): Record<string, FieldValue> {
  const validEvent = ['设备发货','设备签收','项目验收','调试上线','约定日期','其他约定事件'].includes(terms.startEvent);
  return {
    '条款名称': `${contractNo}｜合同服务条款`, '合同号': contractNo, '条款核实状态': '待核实',
    ...(terms.contractType === '销售合同' || terms.contractType === '延保合同' ? { '合同类型': terms.contractType } : {}),
    '责任类型': terms.serviceType === '质保' ? '设备质保' : terms.serviceType === '维保' ? '维保服务' : '其他约定服务',
    '条款版本': version, '起算事件': validEvent ? terms.startEvent : '其他约定事件',
    '起算规则': terms.startRule, '起算依据': terms.complete && !terms.uncertainties && validEvent && terms.startRule ? '合同明确约定' : '待核实',
    '服务周期月数': terms.periodMonths, '服务周期说明': terms.periodText,
    '覆盖范围说明': terms.scope,
    '服务方式': ['上门','远程','上门及远程','不含上门服务'].includes(terms.serviceMode) ? terms.serviceMode : '待核实',
    '服务包型': ['全包','半包','分项约定'].includes(terms.servicePackage) ? terms.servicePackage : '待核实',
    '费用边界': terms.feeBoundary, '服务要求': terms.responseRequirements,
    '周期服务要求': terms.inspectionRequirements, '不包含事项': terms.exclusions,
    '条款依据': terms.evidence,
    '备注': '[AUTO-OCR:v1] ' + JSON.stringify({ version, complete: terms.complete, uncertainties: terms.uncertainties }),
  };
}
function validDay(day: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
}
export interface AutoBatchPlan { key: string; values: Record<string, FieldValue> }
export function batchPlan(source: ContractOutboundChange, clause: BaseRow): AutoBatchPlan {
  const { 批次服务责任: _links, ...f } = clause.fields;
  if (!source.id || !source.batchNo || !source.contractNo || text(f['合同号']).trim() !== source.contractNo.trim()) throw new Error('缺少唯一合同、出库批次或归属不一致');
  if (!clause.record_id || text(f['条款核实状态']) !== '已核实') throw new Error('合同条款待核实');
  const event = text(f['起算事件']);
  if (!['设备发货','设备签收'].includes(event)) throw new Error('本轮仅处理发货、签收起算，其他起算事件暂缓');
  if (event === '设备签收' && source.signatureDates.length !== 1) throw new Error(source.signatureDates.length ? '签收日期存在冲突' : '等待实际签收日期');
  const start = event === '设备发货' ? source.shipmentDate || '' : source.signatureDates[0];
  if (!validDay(start)) throw new Error('所需起算日期缺失或无效');
  const months = Number(text(f['服务周期月数']));
  if (!Number.isSafeInteger(months) || months < 1 || months > 1200) throw new Error('服务周期不明确，不猜测期限');
  const type = text(f['服务责任类型']);
  if (!['质保','维保'].includes(type)) throw new Error('服务责任类型未明确');
  if (!text(f['起算规则']).trim() || !text(f['条款依据']).trim() || !text(f['条款版本']).trim()) throw new Error('缺少条款规则、依据或版本');
  const end = responsibilityEnd(start, months);
  // No date, clause ID/version, receipt notification ID in identity.
  const key = 'auto-v1:' + fingerprint(['合同平台', source.contractNo.trim(), source.id, type]);
  return { key, values: {
    '服务责任名称': `${source.contractNo}｜${source.batchNo}｜${type}`,
    '合同号': source.contractNo.trim(), '合同服务条款': [clause.record_id], '责任生成键': key,
    '责任类型': type === '质保' ? '设备质保' : '维保服务', '记录来源': '业务事件生成',
    '来源系统': '合同平台每日增量', '来源事件ID': source.id, '批次号': source.batchNo,
    '起算规则': text(f['起算规则']), '触发类型': event,
    '触发日期': Date.parse(start + 'T00:00:00+08:00'),
    '服务开始日期': Date.parse(start + 'T00:00:00+08:00'), '服务结束日期': Date.parse(end + 'T00:00:00+08:00'),
    '资料核实状态': '已核实', '我方责任口径': '待核实',
    '条款版本': text(f['条款版本']), '条款快照': JSON.stringify(f),
    '起算事件及凭据': JSON.stringify({ source: '合同平台', outboundId: source.id, batchNo: source.batchNo,
      event, date: start, receiptIds: event === '设备签收' ? source.receiptIds : [] }),
    '备注': '[AUTO-BATCH:v1] ' + JSON.stringify({ sourceUpdatedAt: source.updatedAt }),
  } };
}
