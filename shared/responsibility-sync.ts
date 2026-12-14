export interface ContractDocumentChange {
  id: string; contractNo: string; files: string[]; updatedAt: string;
}
export interface ContractOutboundChange {
  id: string; contractNo: string; batchNo: string; shipmentDate: string | null;
  signatureDates: string[]; receiptIds: string[]; updatedAt: string;
}
export interface ContractChangePage<T> { items: T[]; nextCursor: string | null; until: string }
export interface ExtractedServiceTerms {
  contractType: string; serviceType: string; startEvent: string; startRule: string;
  periodMonths: number; periodText: string; scope: string; serviceMode: string;
  servicePackage: string; feeBoundary: string; responseRequirements: string;
  inspectionRequirements: string; exclusions: string; evidence: string;
  uncertainties: string; complete: boolean;
}
export interface ResponsibilitySyncResult {
  discovered: number; written: number; pending: number; failed: number; baseline: boolean;
}
