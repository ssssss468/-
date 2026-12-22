import type { DeliveryFieldDocument, DeliverySubsystem } from './delivery-fields';
import type { DebuggingState, DeviceTemplateChange } from './debugging-execution';
import { subsystemPhotoRules } from './subsystem-association';

const sorted = (values: string[]) => [...new Set(values)].sort();
const same = (a: string[], b: string[]) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
export function captureDeviceTemplates(subsystems: DeliverySubsystem[] = []): NonNullable<DebuggingState['deviceTemplates']> {
  return Object.fromEntries(subsystems.map(s => [s.id, {
    softwareSystem: s.softwareSystem ?? s.productType,
    photoCategories: [...(s.photoCategories ?? [])],
  }]));
}
/** A read projection only. Historical execution snapshots are never written by GET. */
export function applyDeviceTemplateView(fields: DeliveryFieldDocument, state: DebuggingState): DeviceTemplateChange[] {
  const changes: DeviceTemplateChange[] = [];
  fields.subsystems = fields.subsystems.map(subsystem => {
    if (subsystem.source !== 'base') return subsystem;
    const saved = state.deviceTemplates?.[subsystem.id];
    const previous = saved?.photoCategories ?? subsystem.legacyPhotoCategories;
    if (state.receiptAt && previous !== undefined) {
      // Preserve submitted templates even when the live archive is subsequently classified.
      // Explicit softwareSystem is cleared on this projection so photoCategories remains authoritative.
      const currentClassificationErrors = new Set(subsystemPhotoRules({...subsystem, missingFields: []}).errors);
      const restored = {...subsystem, softwareSystem: undefined,
        productType: saved?.softwareSystem ?? subsystem.solutionTags?.join('、') ?? subsystem.productType,
        photoCategories: [...previous],
        missingFields: (subsystem.missingFields ?? []).filter(error => !currentClassificationErrors.has(error)),
      };
      // Replace errors belonging to the live classification with errors of the restored
      // template, while retaining archive availability and project ownership diagnostics.
      restored.missingFields = subsystemPhotoRules(restored).errors;
      return restored;
    }
    const hasData = state.done.includes('devices')
      || !!state.draft.values['subsystem:' + subsystem.id]?.trim()
      || Object.entries(state.draft.files).some(([key, files]) => key.startsWith('sub:' + subsystem.id + ':') && files.length);
    if (hasData && previous !== undefined && !same(previous, subsystem.photoCategories ?? [])) {
      changes.push({subsystemId:subsystem.id, name:subsystem.number ?? subsystem.name,
        previous: sorted(previous), current: sorted(subsystem.photoCategories ?? [])});
    }
    return subsystem;
  });
  // This removes a stale completion marker from the returned projection, not the stored snapshot.
  if (changes.length && !state.receiptAt) state.done = state.done.filter(task => task !== 'devices');
  return changes;
}
export function legacyDeviceFiles(draft: DebuggingState['draft'], subsystems: DeliverySubsystem[], activeKeys: Set<string>) {
  const prefixes = subsystems.map(s => 'sub:' + s.id + ':');
  return Object.entries(draft.files).filter(([key]) => prefixes.some(prefix => key.startsWith(prefix)) && !activeKeys.has(key));
}
/** Read/save projection: drops draft values and photos of subsystems no longer associated with the ticket. */
export function pruneRemovedSubsystemDraft(
  draft: DebuggingState['draft'], subsystemIds: string[],
): DebuggingState['draft'] {
  const kept = (key: string) => {
    if (!key.startsWith('subsystem:') && !key.startsWith('sub:')) return true;
    return subsystemIds.some(id => key === 'subsystem:' + id ||
      key.startsWith('subsystem:' + id + ':') || key.startsWith('sub:' + id + ':'));
  };
  return {
    ...draft,
    values: Object.fromEntries(Object.entries(draft.values).filter(([key]) => kept(key))),
    files: Object.fromEntries(Object.entries(draft.files).filter(([key]) => kept(key))),
  };
}
