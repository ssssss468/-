export type ArchivePickerKind = 'parties' | 'contacts';

export interface ArchivePickerItem {
  id: string;
  name: string;
  phone?: string;
  address?: string;
}

export interface ArchivePickerList {
  items: ArchivePickerItem[];
}

export interface CreateArchivePartyRequest {
  name: string;
}

export interface CreateArchiveContactRequest {
  name: string;
  phone: string;
}
