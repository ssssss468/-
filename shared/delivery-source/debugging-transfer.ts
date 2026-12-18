export type DebugTransferPerson = { id: string; name: string };
export type DebugTransferBriefing = { id: string; name: string; url: string };

export type ExternalDebugTransferInput = {
  staffId: string;
  revision: number;
  debugProjectListId: string;
};

export type ExternalDebugTransferResult = {
  staffId: string;
  assigneeName: string;
  executionUrl?: string;
  preparationRequired?: boolean;
  debugProjectList: string;
  debugProjectListUrl: string;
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

export type ExternalDebugTransferDocument = {
  ticketId: string;
  ticketNo: string;
  title: string;
  requestId: string;
  serviceAddress: string | null;
  debugRequirement: string | null;
  debugProjectList: string | null;
  debugProjectListUrl: string | null;
  revision: number;
  projectListOptions: readonly DebugTransferBriefing[];
  selectedDebugProjectListId: string | null;
  briefingReselectRequired: boolean;
  state: 'pending' | 'completed' | 'expired';
  options: DebugTransferPerson[];
  assigneeName?: string;
  executionUrl?: string;
  preparationRequired?: boolean;
};
