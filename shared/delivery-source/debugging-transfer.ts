export type DebugTransferPerson = { id: string; name: string };

export type DebugTransferDocument = {
  ticketId: string;
  ticketNo: string;
  title: string;
  revision: number;
  canTransfer: boolean;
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
  state: 'pending' | 'completed' | 'expired';
  options: DebugTransferPerson[];
  assigneeName?: string;
  executionUrl?: string;
};
