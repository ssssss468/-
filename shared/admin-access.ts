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
}

export function customRolePermissions(role: string): RolePermissions | undefined {
  const match = /^aiservice_custom_([a-f0-9]{2})_([a-f0-9]{2})_[a-f0-9]{16}$/.exec(role);
  if (!match) return undefined;
  const read = Number.parseInt(match[1], 16);
  const write = Number.parseInt(match[2], 16);
  return {
    read: adminSections.filter((_, index) => Boolean(read & (1 << index))),
    write: adminSections.filter((section, index) => editableAdminSections.includes(section) && Boolean(write & (1 << index))),
  };
}

export function customRoleId(permissions: RolePermissions, suffix: string) {
  const mask = (sections: AdminSection[]) => adminSections.reduce((value, section, index) =>
    sections.includes(section) ? value | (1 << index) : value, 0).toString(16).padStart(2, '0');
  return 'aiservice_custom_' + mask(permissions.read) + '_' + mask(permissions.write) + '_' + suffix;
}
