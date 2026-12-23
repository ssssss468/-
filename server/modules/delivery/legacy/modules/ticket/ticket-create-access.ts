import { ForbiddenException } from '@nestjs/common';
import type { DeliveryPermissionService } from '../settings/delivery-permission.service';

export const INTERNAL_STAFF_TYPES = new Set([
  'internal_engineer',
  'internal_service',
  'grid_staff',
  'construction_manager',
  'hq_dispatcher',
]);

export interface TicketCreateActor {
  userContext?: {
    userId?: string;
    roles?: string[];
  };
}

export async function canCreateDeliveryTicket(
  actor: TicketCreateActor,
  permission: DeliveryPermissionService,
): Promise<boolean> {
  const userId = actor.userContext?.userId ?? '';
  const staffId = await permission.resolveStaffIdByUserId(userId);
  if (!staffId) return false;
  const staffSource = await permission.staffSource(staffId);
  return staffSource !== null && staffSource !== 'construction_management';
}

export async function assertCanCreateDeliveryTicket(
  actor: TicketCreateActor,
  permission: DeliveryPermissionService,
): Promise<void> {
  if (!await canCreateDeliveryTicket(actor, permission)) {
    throw new ForbiddenException('仅内部人员可以创建交付工单');
  }
}
