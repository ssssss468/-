import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';

export type DebugPreparationSource = {
  projectId?: string | null;
  deliveryFields?: unknown;
};

export const DEBUG_PREPARATION_LABELS = {
  project: '关联项目',
  subsystems: '关联子系统',
  operatorInfo: '运营方/管理方',
} as const;

export function debugPreparationMissing(source: DebugPreparationSource): string[] {
  const values = readDeliveryFieldValues(source.deliveryFields ?? {});
  return [
    ...(!source.projectId ? [DEBUG_PREPARATION_LABELS.project] : []),
    ...(!values.subsystemIds.length ? [DEBUG_PREPARATION_LABELS.subsystems] : []),
    ...(!values.operatorInfo.trim() ? [DEBUG_PREPARATION_LABELS.operatorInfo] : []),
  ];
}

export function isDebugPreparationComplete(source: DebugPreparationSource): boolean {
  return !debugPreparationMissing(source).length;
}

type DebugStaff = {
  staffType?: string | null;
  providerId?: string | null;
};

export function isExternalDebugStaff(person?: DebugStaff | null): boolean {
  return !!person && (person.staffType === 'provider_engineer' || !!person.providerId);
}
