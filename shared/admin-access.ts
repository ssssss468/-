export const adminSections = [
  'projects', 'responsibilities', 'parties', 'contacts', 'providers', 'staff', 'grids', 'workArchive',
] as const;

export type AdminSection = typeof adminSections[number];
const sectionName: Record<AdminSection, string> = {
  projects: '项目档案', responsibilities: '服务责任台账', parties: '运营和使用方',
  contacts: '联系人', providers: '服务商', staff: '服务人员', grids: '服务网格', workArchive: '售后工单',
};
export const configurableRoles = adminSections.flatMap((section) => [
  { id: 'aiservice_' + section + '_read', label: sectionName[section] + '查看员' },
  ...(section === 'workArchive' || section === 'responsibilities' ? [] :
    [{ id: 'aiservice_' + section + '_write', label: sectionName[section] + '维护员' }]),
]);

export interface AdminAccess {
  read: AdminSection[];
  write: AdminSection[];
  managePermissions: boolean;
}
