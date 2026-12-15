import type { BriefingState } from './briefing';
import type { ConstructionDocument, ConstructionDraft } from './construction-execution';
import { debuggingTaskErrors, type DebuggingDraft, type DebuggingTask, type DebuggingInspectionContext } from './debugging-execution';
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
  if (!draft.hiddenRecords.length || draft.hiddenRecords.some(r => !r.part.trim() || !r.item.trim() || !r.spec.trim() || !r.quantity.trim() || !Number.isFinite(Number(r.quantity)) || Number(r.quantity) < 0)) errors.push({ key: 'hiddenRecords', label: '隐蔽工程随工记录表', stage: 'process' });
  for (const rule of requirements) {
    const count = draft.files[rule.key]?.length ?? 0;
    if (count < rule.min || count > rule.max) errors.push({ key: rule.key, stage: rule.stage, label: rule.label + '（' + rule.min + '–' + rule.max + (rule.key === 'checklist' ? '份）' : '张）') });
  }
  return errors;
}

export function debuggingPhotoErrors(draft: DebuggingDraft, subsystems: DeliveryFieldDocument['subsystems']): string[] {
  return subsystems.flatMap(s => {
    const { rules, errors } = subsystemPhotoRules(s);
    return [...errors.map(error => s.name + '：' + error), ...rules.flatMap(r => {
      const count = draft.files['sub:' + s.id + ':' + r.key]?.length ?? 0;
      return (r.required && count < r.min) || count > r.max ? [s.name + '：' + r.name + ' ' + r.min + '–' + r.max + '张'] : [];
    })];
  });
}

export function debuggingSubmitErrors(task: DebuggingTask, draft: DebuggingDraft, fields: Pick<DeliveryFieldDocument, 'values' | 'subsystems'>, acceptanceRequirement?: string | null, inspectionContext?: DebuggingInspectionContext): string[] {
  return [...debuggingTaskErrors(task, draft, fields.values.subsystemIds, acceptanceRequirement, inspectionContext), ...(task === 'devices' ? debuggingPhotoErrors(draft, fields.subsystems) : [])];
}
