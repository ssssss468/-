import { DELIVERY_PERMISSION_CODES } from './delivery-source/permissions';

export const adminSections = [
  'projects', 'responsibilities', 'parties', 'contacts', 'providers', 'staff', 'grids', 'workArchive',
] as const;
export type AdminSection = typeof adminSections[number];

export const adminSectionNames: Record<AdminSection, string> = {
  projects: '项目档案', responsibilities: '服务责任台账', parties: '运营和使用方',
  contacts: '联系人', providers: '服务商', staff: '服务人员', grids: '服务网格', workArchive: '售后工单',
};

export const editableAdminSections: readonly AdminSection[] = ['projects', 'parties', 'contacts', 'providers', 'staff'];
export const administratorRole = 'aiservice_admin';

export const deliveryRoleIds = {
  administrator: administratorRole,
  constructionGroup: 'aiservice_delivery_construction_group',
  debuggingSupervisor: 'aiservice_delivery_debugging_supervisor',
  debuggingStaff: 'aiservice_delivery_debugging_staff',
} as const;

export type DeliveryBuiltinRoleId = typeof deliveryRoleIds[keyof typeof deliveryRoleIds];

export const deliveryBuiltinRoles = [
  { id: deliveryRoleIds.administrator, label: '管理员' },
  { id: deliveryRoleIds.constructionGroup, label: '施工组' },
  { id: deliveryRoleIds.debuggingSupervisor, label: '调试主管' },
  { id: deliveryRoleIds.debuggingStaff, label: '调试人员' },
] as const;

const deliveryRoleKeys = {
  [deliveryRoleIds.constructionGroup]: 'construction',
  [deliveryRoleIds.debuggingSupervisor]: 'debugging-supervisor',
  [deliveryRoleIds.debuggingStaff]: 'debugging-staff',
} as const;

type DeliveryRoleKey = typeof deliveryRoleKeys[keyof typeof deliveryRoleKeys];

export const deliveryRolePermissionCodes: Record<DeliveryBuiltinRoleId, readonly string[]> = {
  [deliveryRoleIds.administrator]: [
    'delivery_construction:view_all',
    'delivery_construction:review',
    'delivery_construction:transfer',
    'delivery_construction:execute_any',
    'delivery_debugging:view_all',
    'delivery_debugging:execute_any',
    'delivery_debugging:transfer',
    'delivery_debugging:external_view',
    'delivery_debugging:external_execute',
    'delivery_debugging:external_review',
    'delivery_debugging:external_transfer',
  ],
  [deliveryRoleIds.constructionGroup]: [
    'delivery_construction:view_all',
    'delivery_construction:review',
    'delivery_construction:transfer',
    'delivery_construction:execute_any',
    'delivery_debugging:transfer',
    'delivery_debugging:external_view',
    'delivery_debugging:external_execute',
    'delivery_debugging:external_review',
    'delivery_debugging:external_transfer',
  ],
  [deliveryRoleIds.debuggingSupervisor]: [
    'delivery_debugging:view_all',
    'delivery_debugging:execute_any',
    'delivery_debugging:transfer',
  ],
  [deliveryRoleIds.debuggingStaff]: [],
};

export function deliveryPermissionsForRole(role: string): readonly string[] {
  const builtinRole = Object.values(deliveryRoleIds).includes(role as DeliveryBuiltinRoleId)
    ? role
    : deliveryRoleKey(role)
      ? deliveryBuiltinRoles.find((item) => item.id !== deliveryRoleIds.administrator &&
        deliveryRoleKeys[item.id as keyof typeof deliveryRoleKeys] === deliveryRoleKey(role))?.id
      : undefined;
  return builtinRole ? deliveryRolePermissionCodes[builtinRole] ?? [] : customRoleDeliveryPermissions(role);
}

export function customRoleDeliveryPermissions(role: string): string[] {
  const match = /^aiservice_custom_([a-f0-9]{2})_([a-f0-9]{2})_([a-f0-9]{3})_[a-f0-9]{16}$/.exec(role);
  if (!match) return [];
  const bits = Number.parseInt(match[3], 16);
  return DELIVERY_PERMISSION_CODES.filter((_, index) => Boolean(bits & (1 << index)));
}

export function isDeliveryBuiltinRole(role: string): role is DeliveryBuiltinRoleId {
  return Object.values(deliveryRoleIds).includes(role as DeliveryBuiltinRoleId) || Boolean(deliveryRoleIdKey(role));
}

export function deliveryRoleIdKey(role: string): DeliveryRoleKey | undefined {
  const match = /^aiservice_delivery_(construction|debugging-supervisor|debugging-staff)_[a-f0-9]{2}_[a-f0-9]{2}_[a-f0-9]{16}$/.exec(role);
  return match?.[1] as DeliveryRoleKey | undefined;
}

export function deliveryRoleKey(role: string): DeliveryRoleKey | undefined {
  return deliveryRoleIdKey(role) ?? deliveryRoleKeys[role as keyof typeof deliveryRoleKeys];
}

export function deliveryRoleKeyForBuiltinRole(role: DeliveryBuiltinRoleId): DeliveryRoleKey | undefined {
  return deliveryRoleKeys[role as keyof typeof deliveryRoleKeys];
}

export function deliveryRoleId(
  role: DeliveryRoleKey,
  permissions: RolePermissions,
  suffix: string,
) {
  const mask = (sections: AdminSection[]) => adminSections.reduce((value, section, index) =>
    sections.includes(section) ? value | (1 << index) : value, 0).toString(16).padStart(2, '0');
  return `aiservice_delivery_${role}_${mask(permissions.read)}_${mask(permissions.write)}_${suffix}`;
}

export interface RolePermissions {
  read: AdminSection[];
  write: AdminSection[];
}

export interface AdminAccess extends RolePermissions {
  managePermissions: boolean;
}

export interface ConfigurableRole extends RolePermissions {
  id: string;
  label: string;
  deliveryPermissions?: string[];
}

export interface AdminAccountOption {
  id: string;
  name: string;
  department?: string;
}

export interface AdminUserAssignment extends AdminAccountOption {
  roleIds: string[];
}

export interface AdminUserAssignmentList {
  users: AdminUserAssignment[];
  total: number;
  hasMore: boolean;
  incomplete?: boolean;
}

export const PERMISSION_AUDIT_ACTIONS = ['user_roles', 'role_create', 'role_update'] as const;
export type PermissionAuditAction = (typeof PERMISSION_AUDIT_ACTIONS)[number];

export const PERMISSION_AUDIT_ACTION_LABELS: Record<PermissionAuditAction, string> = {
  user_roles: '使用人角色变更',
  role_create: '新建角色',
  role_update: '角色权限变更',
};

export function isPermissionAuditAction(value: string): value is PermissionAuditAction {
  return (PERMISSION_AUDIT_ACTIONS as readonly string[]).includes(value);
}

export function permissionAuditActionLabel(value: string): string {
  return isPermissionAuditAction(value) ? PERMISSION_AUDIT_ACTION_LABELS[value] : '权限变更';
}

export interface PermissionAuditRoleRef {
  id: string;
  label: string;
}

export interface PermissionAuditPermissionChange {
  label: string;
  before: string;
  after: string;
}

export interface PermissionAuditDetail {
  addedRoles?: PermissionAuditRoleRef[];
  removedRoles?: PermissionAuditRoleRef[];
  changedPermissions?: PermissionAuditPermissionChange[];
}

export interface PermissionAuditLogItem {
  id: string;
  action: PermissionAuditAction;
  actorId: string;
  actorName: string;
  targetUserId?: string;
  targetUserName?: string;
  roleId?: string;
  roleName?: string;
  summary: string;
  detail: PermissionAuditDetail;
  createdAt: string;
}

export interface PermissionAuditLogList {
  logs: PermissionAuditLogItem[];
  total: number;
  hasMore: boolean;
}

export function customRolePermissions(role: string): RolePermissions | undefined {
  const normalized = role.replace(/^(aiservice_custom_[a-f0-9]{2}_[a-f0-9]{2})_[a-f0-9]{3}(_[a-f0-9]{16})$/, '$1$2');
  const match = /^(?:aiservice_custom|aiservice_delivery_(?:construction|debugging-supervisor|debugging-staff))_([a-f0-9]{2})_([a-f0-9]{2})_[a-f0-9]{16}$/.exec(normalized);
  if (!match) return undefined;
  const read = Number.parseInt(match[1], 16);
  const write = Number.parseInt(match[2], 16);
  return {
    read: adminSections.filter((_, index) => Boolean(read & (1 << index))),
    write: adminSections.filter((section, index) => editableAdminSections.includes(section) && Boolean(write & (1 << index))),
  };
}

export function customRoleId(
  permissions: RolePermissions,
  suffix: string,
  deliveryPermissions: readonly string[] = [],
) {
  const mask = (sections: AdminSection[]) => adminSections.reduce((value, section, index) =>
    sections.includes(section) ? value | (1 << index) : value, 0).toString(16).padStart(2, '0');
  const deliveryMask = DELIVERY_PERMISSION_CODES.reduce((value, code, index) =>
    deliveryPermissions.includes(code) ? value | (1 << index) : value, 0).toString(16).padStart(3, '0');
  return 'aiservice_custom_' + mask(permissions.read) + '_' + mask(permissions.write) + '_' + deliveryMask + '_' + suffix;
}
