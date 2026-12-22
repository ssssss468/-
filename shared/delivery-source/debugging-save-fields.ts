import { subsystemIdentity } from '../subsystem-display';
import { DEBUGGING_VALUE_FIELDS, debuggingSubsystemDescription, type DebuggingDocument, type DebuggingDraft } from './debugging-execution';
import { deviceGroups } from './device-channels';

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
    for (const group of deviceGroups(subsystem)) {
      const title = prefix + (group.title ? group.title + ' · ' : '');
      if (group.valueKey) values.push({ key: group.valueKey, label: title + '调试说明' });
      for (const rule of group.photos) files.push({ key: rule.fileKey, label: title + rule.name });
    }
  }
  return { values, files };
}
