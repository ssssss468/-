import { z } from 'zod';

const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, '请选择有效时刻');
export const assistWorkRange = z.object({
  date: z.iso.date('请选择有效日期'), startTime: time, endTime: time,
}).strict().refine(value => value.endTime > value.startTime, { message: '结束时刻须晚于开始时刻', path: ['endTime'] });
export type AssistWorkRange = z.infer<typeof assistWorkRange>;
export const assistWorkCommand = assistWorkRange.safeExtend({ revision: z.number().int().nonnegative(), requestId: z.uuid() });
export interface AssistWorkDocument { revision: number; canEdit: boolean; value: AssistWorkRange | null }
