export const adminSections = [
  'projects', 'responsibilities', 'parties', 'contacts', 'providers', 'staff', 'grids', 'workArchive',
] as const;

export type AdminSection = typeof adminSections[number];
export interface AdminAccess {
  read: AdminSection[];
  write: AdminSection[];
}
