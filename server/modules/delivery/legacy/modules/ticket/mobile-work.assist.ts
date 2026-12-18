import type { PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, inArray, or } from 'drizzle-orm';
import { assistWorkRange } from '@shared/delivery-source/assist-work-hours';
import { hoursRecord } from '@shared/delivery-source/debugging-execution';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import { ticketExecRecord } from '../../database/schema';
import type { TicketRow } from './ticket-support.service';

/** Only saved hours belonging to the current assistant count as completed input. */
export async function completedAssistTickets(db: PostgresJsDatabase, rows: TicketRow[], actor: string) {
  const ids = actor ? rows.filter(row => readDeliveryFieldValues(row.deliveryFields).assistDebugStaffId === actor).map(row => row.id) : [];
  const completed = new Set<string>();
  if (!ids.length) return completed;
  const records = await db.select({ ticketId: ticketExecRecord.ticketId, payload: ticketExecRecord.executionPayload })
    .from(ticketExecRecord).where(and(
      inArray(ticketExecRecord.ticketId, ids), eq(ticketExecRecord.staffId, actor),
      or(and(eq(ticketExecRecord.procedureName, '调试执行快照'), eq(ticketExecRecord.actionName, '登记协助工时')), eq(ticketExecRecord.procedureName, '协助调试执行工时')),
    ));
  for (const record of records) {
    const parsed = hoursRecord.safeParse((record.payload as { assistHours?: unknown } | null)?.assistHours);
    if (parsed.success && parsed.data.staffId === actor) completed.add(record.ticketId);
    if (assistWorkRange.safeParse((record.payload as {assistWorkHours?: unknown} | null)?.assistWorkHours).success) completed.add(record.ticketId);
  }
  return completed;
}
