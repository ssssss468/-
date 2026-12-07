import { ForbiddenException } from '@nestjs/common';
import type { Request } from 'express';
import { administratorRole, adminSections, customRolePermissions, editableAdminSections, type AdminAccess, type AdminSection } from '../../../shared/admin-access';
import type { EntityKey } from '../../../shared/api.interface';
import { localWorkPilot } from '../work-orders/work-order.model';

export function canManageAdminAccess(req: Request) {
  const user = req.userContext;
  return Boolean(user?.userId && !user.isSystemAccount && user.roles?.includes(administratorRole));
}

export function adminAccess(req: Request): AdminAccess {
  const user = req.userContext;
  const roles = new Set(user?.userId && !user.isSystemAccount ? user.roles : []);
  const administrator = roles.has(administratorRole) || localWorkPilot();
  const custom = [...roles].flatMap((role) => customRolePermissions(role) ?? []);
  const write = editableAdminSections.filter((section) =>
    administrator || roles.has('aiservice_' + section + '_write') || custom.some((item) => item.write.includes(section)));
  const read = adminSections.filter((section) =>
    administrator || write.includes(section) || roles.has('aiservice_' + section + '_read') ||
    custom.some((item) => item.read.includes(section)));
  return { read, write, managePermissions: canManageAdminAccess(req) };
}

export function requireAdminAccess(req: Request, section: AdminSection, action: 'read' | 'write' = 'read') {
  if (!adminAccess(req)[action].includes(section)) throw new ForbiddenException('没有此功能的权限。');
}

export function sectionForEntity(key: EntityKey): AdminSection {
  return key === 'partyRelations' || key === 'contactRelations' ? 'projects' : key;
}
