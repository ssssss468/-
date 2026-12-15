import { z } from 'zod';

const instant = z.iso.datetime({ offset: true });
export const correctArrival = z.object({
  action: z.literal('correctArrival'),
  revision: z.number().int().nonnegative(),
  visitIndex: z.number().int().nonnegative(),
  recordedAt: instant,
  arrivalAt: instant,
}).strict();

export const arrivalHistory = z.array(z.object({
  visitIndex: z.number().int().nonnegative(),
  recordedAt: instant,
  previous: instant,
  arrivalAt: instant,
  operatorId: z.string().min(1),
  changedAt: instant,
})).optional();

export type ArrivalHistory = z.infer<typeof arrivalHistory>;
export type CorrectArrival = z.infer<typeof correctArrival>;

// The latest entry is the effective time. The original check-in is never overwritten.
export function appendArrival(
  history: ArrivalHistory,
  command: CorrectArrival,
  operatorId: string,
): ArrivalHistory {
  const { visitIndex, recordedAt } = command;
  const previous = history?.at(-1)?.arrivalAt ?? recordedAt;
  const arrivalAt = new Date(command.arrivalAt).toISOString();
  if (Date.parse(previous) === Date.parse(arrivalAt)) return history;
  return [...(history ?? []), {
    visitIndex, recordedAt, previous, arrivalAt, operatorId, changedAt: new Date().toISOString(),
  }];
}
