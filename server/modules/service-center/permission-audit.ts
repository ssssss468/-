import {
  adminSectionNames,
  adminSections,
  type AdminSection,
  type PermissionAuditPermissionChange,
  type RolePermissions,
} from '../../../shared/admin-access';
import { DELIVERY_PERMISSIONS } from '@shared/delivery-source/permissions';

export interface PermissionLevelSnapshot extends RolePermissions {
  deliveryPermissions: readonly string[];
}

function sectionLevel(permissions: RolePermissions, section: AdminSection): string {
  if (permissions.write.includes(section)) return '查看和维护';
  if (permissions.read.includes(section)) return '查看';
  return '无权限';
}

export function permissionChanges(
  before: PermissionLevelSnapshot,
  after: PermissionLevelSnapshot,
): PermissionAuditPermissionChange[] {
  const changes: PermissionAuditPermissionChange[] = [];
  for (const section of adminSections) {
    const previous = sectionLevel(before, section);
    const next = sectionLevel(after, section);
    if (previous !== next) {
      changes.push({ label: adminSectionNames[section], before: previous, after: next });
    }
  }
  for (const permission of DELIVERY_PERMISSIONS) {
    const previous = before.deliveryPermissions.includes(permission.code);
    const next = after.deliveryPermissions.includes(permission.code);
    if (previous !== next) {
      changes.push({
        label: permission.label,
        before: previous ? '允许' : '无权限',
        after: next ? '允许' : '无权限',
      });
    }
  }
  return changes;
}
