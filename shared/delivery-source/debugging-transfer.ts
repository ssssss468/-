export type DebugTransferPerson = { id: string; name: string; phone?: string };
export type DebugTransferBriefing = { id: string; name: string; url: string };
export type DebugTransferBriefingItem = { name: string; url: string };

export type ExternalDebugTransferInput = {
  staffId: string;
  revision: number;
  /** 调试交底资料多选 id 列表（旧客户端单值字段 debugProjectListId 仍兼容）。 */
  debugProjectListIds: string[];
};

export type ExternalDebugTransferResult = {
  staffId: string;
  assigneeName: string;
  executionUrl?: string;
  preparationRequired?: boolean;
  debugProjectList: string;
  debugProjectListUrl: string;
  debugProjectListItems?: DebugTransferBriefingItem[];
};

export type DebugTransferDocument = {
  ticketId: string;
  ticketNo: string;
  title: string;
  revision: number;
  canTransfer: boolean;
  reason?: string;
  internalOptions: DebugTransferPerson[];
  externalState: 'pending' | 'sending' | 'sent' | 'failed' | null;
};

export type DebugBriefingDocument = {
  ticketId: string;
  ticketNo: string;
  title: string;
  revision: number;
  canEdit: boolean;
  reason?: string;
  options: readonly DebugTransferBriefing[];
  selectedIds: string[];
  items: DebugTransferBriefingItem[];
};

export type DebugBriefingSaveInput = {
  revision: number;
  debugProjectListIds: string[];
};

export type ExternalDebugTransferDocument = {
  ticketId: string;
  ticketNo: string;
  title: string;
  requestId: string;
  serviceAddress: string | null;
  debugRequirement: string | null;
  debugProjectList: string | null;
  debugProjectListUrl: string | null;
  debugProjectListItems: DebugTransferBriefingItem[];
  revision: number;
  projectListOptions: readonly DebugTransferBriefing[];
  /** 待办已登记的调试交底资料在有效目录中匹配到的 id（多选回显）。 */
  selectedDebugProjectListIds: string[];
  /** 兼容旧客户端的单选回显字段。 */
  selectedDebugProjectListId?: string | null;
  briefingReselectRequired: boolean;
  state: 'pending' | 'completed' | 'expired';
  options: DebugTransferPerson[];
  assigneeName?: string;
  executionUrl?: string;
  preparationRequired?: boolean;
};
