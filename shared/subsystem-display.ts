import type { BusinessRecord } from './api.interface';

/** Display identity only. Stable Base IDs and historical names remain business references. */
export interface SubsystemDisplayIdentity {
  id: string;
  name?: string | null;
  number?: string | null;
  softwareSystem?: string | null;
  systemSoftware?: string | null;
}

export function subsystemIdentity(item: SubsystemDisplayIdentity): string {
  return item.number?.trim() || `编号待补（${item.id.replace(/^base:/, '').slice(-6)}）`;
}

export function subsystemRecordIdentity(item: BusinessRecord): string {
  return subsystemIdentity({ id: item.id, number: String(item.values['子系统编号'] ?? '') });
}

export function subsystemRecordLabel(item: BusinessRecord): string {
  const project = (item.labels['所属项目'] ?? []).filter(Boolean).join('、');
  const software = String(item.values['软件类型'] ?? '').trim();
  return [subsystemRecordIdentity(item), project || item.name, software].filter(Boolean).join(' · ');
}

export function subsystemRecordOptionLabel(item: BusinessRecord): string {
  return String(item.values['子系统名称'] ?? '').trim() || item.name?.trim() || subsystemRecordIdentity(item);
}

export function subsystemOptionLabel(item: SubsystemDisplayIdentity): string {
  return item.name?.trim() || subsystemIdentity(item);
}

export function subsystemCountNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function normalizeSubsystemRecordCounts(record: BusinessRecord): BusinessRecord {
  const values = { ...record.values };
  const parkingSpaceCount = subsystemCountNumber(values['车位数']);
  const channelCount = subsystemCountNumber(values['通道数']);
  if (parkingSpaceCount !== null) values['车位数'] = parkingSpaceCount;
  if (channelCount !== null) values['通道数'] = channelCount;
  return { ...record, values };
}
