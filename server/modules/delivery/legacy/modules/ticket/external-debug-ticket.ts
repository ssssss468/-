import type { PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { eq, inArray } from 'drizzle-orm';
import { readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import { staff, ticket } from '../../database/schema';
import { isExternalDebugStaff } from '../../../debug-preparation';

/** 工单上关联调试/协助调试人员的档案 ID（用于判定外部服务商调试工单）。 */
export function ticketDebugStaffIds(deliveryFields: unknown): string[] {
  const values = readDeliveryFieldValues(deliveryFields ?? {});
  return [values.debugStaffId, values.assistDebugStaffId].filter(
    (id): id is string => !!id,
  );
}

/** 批量查出属于外部服务商（staffType=provider_engineer）的人员 ID。 */
export async function providerDebugStaffIds(
  db: PostgresJsDatabase,
  staffIds: string[],
): Promise<Set<string>> {
  const unique = [...new Set(staffIds)];
  if (!unique.length) return new Set<string>();
  const rows = await db
    .select({ id: staff.id, staffType: staff.staffType })
    .from(staff)
    .where(inArray(staff.id, unique));
  return new Set(
    rows.filter(row => isExternalDebugStaff(row)).map(row => row.id),
  );
}

/** 依据已查出的外部服务商人员集合判断工单是否为外部调试工单。 */
export function isExternalDebugTicket(
  deliveryFields: unknown,
  providerIds: Set<string>,
): boolean {
  return ticketDebugStaffIds(deliveryFields).some(id => providerIds.has(id));
}

/** 单工单外部调试判定（调试/协助调试任一为外部服务商即算）。 */
export async function loadExternalDebugTicketFlag(
  db: PostgresJsDatabase,
  deliveryFields: unknown,
): Promise<boolean> {
  const ids = ticketDebugStaffIds(deliveryFields);
  if (!ids.length) return false;
  const providers = await providerDebugStaffIds(db, ids);
  return isExternalDebugTicket(deliveryFields, providers);
}

/** 按工单 ID 查询并判定外部调试工单。 */
export async function isExternalDebugTicketById(
  db: PostgresJsDatabase,
  ticketId: string,
): Promise<boolean> {
  const rows = await db
    .select({ deliveryFields: ticket.deliveryFields })
    .from(ticket)
    .where(eq(ticket.id, ticketId))
    .limit(1);
  const row = rows[0];
  if (!row) return false;
  return loadExternalDebugTicketFlag(db, row.deliveryFields);
}
