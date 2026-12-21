export type ArchivePickerKind = 'parties' | 'contacts';

export interface ArchivePickerItem {
  id: string;
  name: string;
  phone?: string;
  address?: string;
  partyId?: string;
  organization?: string;
}

export interface ArchivePickerList {
  items: ArchivePickerItem[];
}

export interface CreateArchivePartyRequest {
  name: string;
  creditCode?: string;
  address?: string;
  status?: '有效' | '停用';
  note?: string;
}

export interface CreateArchiveContactRequest {
  name: string;
  phone: string;
  partyId?: string;
}
