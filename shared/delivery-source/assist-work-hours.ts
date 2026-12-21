import { z } from 'zod';

const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, '请选择有效时刻');
const legacyRange = z.object({
  date: z.iso.date('请选择有效日期'), startTime: time, endTime: time,
}).strict().refine(value => value.endTime > value.startTime, { message: '结束时刻须晚于开始时刻', path: ['endTime'] });
const dateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/, '请选择有效时间');
const spanRange = z.object({ startAt: dateTime, endAt: dateTime }).strict()
  .refine(value => value.endAt > value.startAt, { message: '结束时间须晚于开始时间', path: ['endAt'] });
export const assistWorkRange = z.union([spanRange, legacyRange]);
export type AssistWorkRange = z.infer<typeof assistWorkRange>;
export const assistWorkCommand = spanRange.safeExtend({ revision: z.number().int().nonnegative(), requestId: z.uuid() });
export type AssistWorkCommandValue = z.infer<typeof assistWorkCommand>;
export function assistWorkSpanMinutes(value: AssistWorkRange): number {
  if ('startAt' in value) {
    const at = (text: string) => Date.UTC(Number(text.slice(0, 4)), Number(text.slice(5, 7)) - 1, Number(text.slice(8, 10)), Number(text.slice(11, 13)), Number(text.slice(14, 16)));
    return (at(value.endAt) - at(value.startAt)) / 60000;
  }
  const minutes = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3));
  return minutes(value.endTime) - minutes(value.startTime);
}
export function formatAssistWorkSpan(value: AssistWorkRange): string {
  if ('startAt' in value) {
    const start = value.startAt.replace('T', ' ');
    const end = value.endAt.slice(0, 10) === value.startAt.slice(0, 10) ? value.endAt.slice(11) : value.endAt.replace('T', ' ');
    return start + '—' + end;
  }
  return value.date + ' ' + value.startTime + '—' + value.endTime;
}
export interface AssistWorkDocument { revision: number; canEdit: boolean; value: AssistWorkRange | null }
