import { z } from 'zod';
import { assistWorkRange, formatAssistWorkSpan } from '@shared/delivery-source/assist-work-hours';
import type { ExecRecord } from '@shared/delivery-source/api.interface';

type AssistWorkValue = z.infer<typeof assistWorkRange>;

export type AssistWorkDisplay = AssistWorkValue & {
  staffName: string | null;
  happenedAt: string;
  hours: number;
  spanText: string;
};

const readAssistWork = (payload: Record<string, unknown> | null): AssistWorkValue | null => {
  const parsed = assistWorkRange.safeParse(payload?.assistWorkHours);
  return parsed.success ? parsed.data : null;
};

export const isAssistWorkRecord = (record: ExecRecord) =>
  record.procedureName === '协助调试执行工时'
  || (record.procedureName === '调试执行快照' && record.actionName === '登记协助工时')
  || Boolean(readAssistWork(record.executionPayload));

export const readAssistWorkRecord = (record: ExecRecord): AssistWorkDisplay | null => {
  const value = readAssistWork(record.executionPayload);
  if (!value) return null;
  return { ...value, staffName: record.staffName, happenedAt: record.happenedAt, hours: record.workMinutes ?? 0, spanText: formatAssistWorkSpan(value) };
};
