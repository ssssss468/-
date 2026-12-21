import { subsystemIdentity } from '../subsystem-display';
import { DEBUGGING_VALUE_FIELDS, debuggingSubsystemDescription, type DebuggingDocument, type DebuggingDraft } from './debugging-execution';
import { subsystemPhotoRules } from './subsystem-association';

export function debuggingSaveFields(doc: DebuggingDocument, draft: DebuggingDraft) {
  const keys = ['equipmentConsistent'];
  if (draft.values.equipmentConsistent === '不一致') keys.push('inconsistentNote');
  if (doc.inspectionContext?.checklistStatus !== 'not_applicable') {
    keys.push('constructionResult');
    if (['非我司施工不合格', '我司施工不合格'].includes(draft.values.constructionResult)) keys.push('abnormalNote');
  }
  keys.push('trainingStart', 'trainingEnd');
  const values = keys.map(key => ({ key, label: DEBUGGING_VALUE_FIELDS[key].label }));
  const files = [{ key: 'constructionConfirmation', label: '施工确认表' }, { key: 'debugInspection', label: '调试检查清单' }, { key: 'training', label: '客户签字培训记录' }];
  for (const subsystem of doc.fields.subsystems) {
    const prefix = subsystemIdentity(subsystem) + ' · ';
    values.push({ key: `subsystem:${subsystem.id}`, label: prefix + debuggingSubsystemDescription(subsystem.productType).label });
    for (const rule of subsystemPhotoRules(subsystem).rules) {
      files.push({ key: `sub:${subsystem.id}:${rule.key}`, label: prefix + rule.name });
    }
  }
  return { values, files };
}
