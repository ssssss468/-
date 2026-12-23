import { DEBUGGING_VALUE_FIELDS, type DebuggingDocument, type DebuggingDraft } from './debugging-execution';

export function debuggingSaveFields(doc: DebuggingDocument, draft: DebuggingDraft) {
  const keys = ['equipmentConsistent'];
  if (draft.values.equipmentConsistent === '不一致') keys.push('inconsistentNote');
  if (doc.inspectionContext?.checklistStatus !== 'not_applicable') {
    keys.push('constructionResult');
    if (['非我司施工不合格', '我司施工不合格'].includes(draft.values.constructionResult)) keys.push('abnormalNote');
  }
  keys.push('trainingStart', 'trainingEnd');
  const values = keys.map(key => ({ key, label: DEBUGGING_VALUE_FIELDS[key].label }));
  const files = [{ key: 'constructionConfirmation', label: '施工确认表' }, { key: 'training', label: '客户签字培训记录' }];
  return { values, files };
}
