import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import type { PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, desc, eq } from 'drizzle-orm';
import { assistWorkCommand, assistWorkRange, assistWorkSpanMinutes, formatAssistWorkSpan, type AssistWorkDocument } from '@shared/delivery-source/assist-work-hours';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import { ticket, ticketExecRecord, ticketLog } from '../../database/schema';
import type { TicketRow } from './ticket-support.service';

export const ASSIST_WORK_PROCEDURE = '协助调试执行工时';
export function requireAssistant(row: TicketRow, actor: string | null, manager = false) {
  if (manager && row.ticketType === 'delivery') return;
  if (!actor || row.ticketType !== 'delivery' || readDeliveryFieldValues(row.deliveryFields).assistDebugStaffId !== actor)
    throw new ForbiddenException('仅本单指定协助调试人员可填写执行工时');
}
const editable = (row: TicketRow) => !['cancelled', 'closed', 'completed'].includes(row.status);
export async function getAssistWork(db: PostgresJsDatabase, row: TicketRow, actor: string, manager = false): Promise<AssistWorkDocument> {
  requireAssistant(row, actor, manager);
  const records = await db.select({payload: ticketExecRecord.executionPayload}).from(ticketExecRecord)
    .where(and(eq(ticketExecRecord.ticketId, row.id), eq(ticketExecRecord.staffId, actor), eq(ticketExecRecord.procedureName, ASSIST_WORK_PROCEDURE)))
    .orderBy(desc(ticketExecRecord.happenedAt), desc(ticketExecRecord.id)).limit(1);
  const parsed = assistWorkRange.safeParse((records[0]?.payload as { assistWorkHours?: unknown } | null)?.assistWorkHours);
  return {revision: row.deliveryRevision ?? 0, canEdit: editable(row), value: parsed.success ? parsed.data : null};
}
export async function saveAssistWork(db: PostgresJsDatabase, id: string, actor: string, user: string, input: unknown, nextNo: () => Promise<string>, manager = false) {
  const parsed = assistWorkCommand.safeParse(input);
  if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message ?? '请填写执行工时');
  const {revision, requestId, ...value} = parsed.data;
  await db.transaction(async tx => {
    const [row] = await tx.select().from(ticket).where(eq(ticket.id, id)).for('update');
    if (!row) throw new BadRequestException('工单不存在');
    requireAssistant(row, actor, manager);
    const prior = await tx.select({payload: ticketExecRecord.executionPayload}).from(ticketExecRecord).where(and(
      eq(ticketExecRecord.ticketId, id), eq(ticketExecRecord.staffId, actor), eq(ticketExecRecord.procedureName, ASSIST_WORK_PROCEDURE),
    ));
    const replay = prior.find(record => (record.payload as {requestId?: string})?.requestId === requestId);
    if (replay) {
      const saved = replay.payload as {assistWorkHours?: unknown; revision?: number};
      if (saved.revision !== revision || JSON.stringify(saved.assistWorkHours) !== JSON.stringify(value)) throw new ConflictException('本次请求已提交，请刷新后重试');
      return;
    }
    if (!editable(row)) throw new BadRequestException('当前工单仅可查看');
    if ((row.deliveryRevision ?? 0) !== revision) throw new ConflictException('工单已更新，请刷新后重试');
    const workMinutes = assistWorkSpanMinutes(value);
    const hours = workMinutes / 60;
    await tx.update(ticket).set({deliveryRevision: revision + 1, updatedAt: new Date(), updatedBy: user}).where(eq(ticket.id, id));
    await tx.insert(ticketExecRecord).values({ticketId: id, staffId: actor, recordNo: await nextNo(), recordType: 'procedure', deliveryNode: 'debugging', procedureName: ASSIST_WORK_PROCEDURE, actionName: '填写协助执行工时', happenedAt: new Date(), workMinutes, executionPayload: {assistWorkHours: value, hours, requestId, revision}, createdBy: user});
    await tx.insert(ticketLog).values({ticketId: id, action: 'assist_work_hours', content: '协助调试执行工时：' + formatAssistWorkSpan(value), operator: user});
  });
}
