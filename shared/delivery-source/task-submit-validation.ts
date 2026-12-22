import { deviceGroups, deviceGroupErrors } from './device-channels';
import { subsystemIdentity } from '../subsystem-display';
import type { BriefingState } from './briefing';
import type { ConstructionDocument, ConstructionDraft, ConstructionStep } from './construction-execution';
import { debuggingTaskErrors, pointTime, type DebuggingDocument, type DebuggingDraft, type DebuggingTask, type DebuggingInspectionContext } from './debugging-execution';
import type { DeliveryFieldDocument } from './delivery-fields';
import { subsystemPhotoRules } from './subsystem-association';

export function briefingSubmitErrors(state: Pick<BriefingState, 'appointmentAt' | 'files'>, hasWorker: boolean): string[] {
  return [...(!state.appointmentAt ? ['预约交底时间'] : []), ...(!state.files.length ? ['交底资料'] : []), ...(!hasWorker ? ['施工执行人员'] : [])];
}

export function constructionSubmitErrors(
  doc: Pick<ConstructionDocument, 'requirementsReady' | 'requirements' | 'budgetError'>,
  draft: ConstructionDraft,
): string[] {
  if (!doc.requirementsReady || doc.budgetError) {
    return [doc.budgetError || '施工清单校验尚未就绪，可先暂存资料'];
  }
  return constructionMissingItems(doc.requirements, draft).map(item => item.label);
}

/** The same checks drive both the server gate and links back to the form. */
export function constructionMissingItems(requirements: ConstructionDocument['requirements'], draft: ConstructionDraft) {
  const errors: { key: string; label: string; stage: 'execution' | 'process' | 'finish' }[] = [];
  for (const rule of requirements) {
    const count = draft.files[rule.key]?.length ?? 0;
    if (count < rule.min || count > rule.max) errors.push({ key: rule.key, stage: rule.stage, label: rule.label + '（' + rule.min + '–' + rule.max + (rule.key === 'checklist' ? '份）' : '张）') });
  }
  return errors;
}

export function constructionNodeComplete(doc: ConstructionDocument, draft: ConstructionDraft, step: ConstructionStep, signed: boolean): boolean {
  if (step === 'appointment') return !!doc.appointmentAt;
  if (step === 'sign') return signed;
  if (step === 'customer') return !!doc.state.customerReceivedAt;
  if (doc.state.submittedAt) return true;
  if (step === 'process' && (!doc.requirementsReady || doc.budgetError)) return false;
  const requirements = doc.requirements.filter(rule => rule.stage === step);
  if (step !== 'process' && !requirements.length) return false;
  return constructionMissingItems(requirements, draft).length === 0;
}

export function debuggingPhotoErrors(draft: DebuggingDraft, subsystems: DeliveryFieldDocument['subsystems']): string[] {
  return subsystems.flatMap(s => {
    const { errors } = subsystemPhotoRules(s);
    const issues = errors.map(error => subsystemIdentity(s) + '：' + error);
    for (const group of deviceGroups(s)) {
      const missing = deviceGroupErrors(group, draft);
      if (missing.length) issues.push(subsystemIdentity(s) + '：' + (group.title ? group.title + ' ' : '') + missing.join('、'));
    }
    return issues;
  });
}

export function debuggingSubmitErrors(task: DebuggingTask, draft: DebuggingDraft, fields: Pick<DeliveryFieldDocument, 'values' | 'subsystems'>, acceptanceRequirement?: string | null, inspectionContext?: DebuggingInspectionContext): string[] {
  return [...debuggingTaskErrors(task, draft, fields.values.subsystemIds, acceptanceRequirement, inspectionContext), ...(task === 'devices' ? debuggingPhotoErrors(draft, fields.subsystems) : [])];
}

const DEBUGGING_RECEIPT_TASKS: [DebuggingTask, string][] = [['inspection', '现场核查'], ['devices', '设备调试'], ['training', '客户培训']];

export interface DebuggingReceiptBlocker {
  key:string;
  task?:DebuggingTask;
  label: string;
  errors: string[];
}

export function debuggingReceiptBlockers(
  doc: Pick<DebuggingDocument, 'state' | 'templateChanges' | 'fields' | 'inspectionContext'>,
  draft: DebuggingDraft,
): DebuggingReceiptBlocker[] {
  const blockers: DebuggingReceiptBlocker[] = [];
  const state = doc.state;
  if (!state.appointmentAt) blockers.push({ key: 'appointment', label: '预约上门', errors: ['预约上门时间'] });
  const visit = state.visits.at(-1);
  if (!state.visits.length || state.pendingDeparture || visit?.closedBySave) blockers.push({ key: 'checkin', label: '签到', errors: ['现场签到'] });
  if (visit) {
    const returnErrors: string[] = [];
    if (visit.closedBySave || !pointTime(visit, 'checkout')) returnErrors.push('签退打卡');
    if (visit.closedBySave || !pointTime(visit, 'returned')) returnErrors.push('回到驻点打卡');
    if (returnErrors.length) blockers.push({ key: 'return', label: '签退', errors: returnErrors });
  }
  for (const [task, label] of DEBUGGING_RECEIPT_TASKS) {
    const errors = debuggingSubmitErrors(task, draft, doc.fields, doc.fields.source.acceptanceRequirement, doc.inspectionContext);
    if (task === 'devices') {
      if (doc.templateChanges?.length) errors.push('设备调试模板已变更，请核对设备调试资料后重新提交');
      if (doc.fields.values.subsystemIds.some(id => !doc.fields.subsystems.some(item => item.id === id))) errors.push('关联子系统档案不可用');
    }
    if (errors.length) blockers.push({ key: task, task, label, errors: [...new Set(errors)] });
  }
  return blockers;
}

export function debuggingReceiptErrorText(blockers: DebuggingReceiptBlocker[]): string {
  return '请先完成以下调试节点后再提交回单：' + blockers.map(item => item.label + '（' + item.errors.join('、') + '）').join('；');
}

export function debuggingNodeComplete(doc: DebuggingDocument, draft: DebuggingDraft, node: string): boolean {
  if (node === 'appointment') return !!doc.state.appointmentAt;
  if (node === 'checkin') {
    const visit = doc.state.visits.at(-1);
    return !!visit && !visit.closedBySave && !doc.state.pendingDeparture;
  }
  if (node === 'return') {
    const visit = doc.state.visits.at(-1);
    return !!visit && !visit.closedBySave && !!pointTime(visit, 'checkout') && !!pointTime(visit, 'returned') && !doc.state.pendingDeparture;
  }
  if (node === 'acceptance') return !!doc.state.customerAt;
  if (node !== 'inspection' && node !== 'devices' && node !== 'training') return false;
  if (doc.state.receiptAt) return true;
  if (node === 'devices' && doc.templateChanges?.length) return false;
  if (node === 'devices' && doc.fields.values.subsystemIds.some(id => !doc.fields.subsystems.some(item => item.id === id))) return false;
  return debuggingSubmitErrors(node, draft, doc.fields, doc.fields.source.acceptanceRequirement, doc.inspectionContext).length === 0;
}
