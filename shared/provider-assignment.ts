import { z } from 'zod';
import type { DeliveryFieldDocument } from './delivery-source/delivery-fields';
import type { SurveyApprovalResult } from './delivery-source/survey-approvals';
export interface ProviderAssignmentDetails {
  document: DeliveryFieldDocument;
  ticketNo: string;
  title: string;
  createdAt: string;
  contractName: string | null;
  salesName: string | null;
  people: { id: string; name: string }[];
  surveyApprovals?: SurveyApprovalResult;
}
export const providerAssignmentSchema = z
  .object({
    constructionStaffId: z.uuid('请选择施工服务商'),
    debugStaffId: z.union([z.uuid(), z.literal('')]).default(''),
    revision: z.number().int().nonnegative(),
  })
  .strict();
export type ProviderAssignmentRequest = z.infer<typeof providerAssignmentSchema>;
export interface ProviderAssignmentDocument {
  selectedStaff: {id:string;name:string}[];
  ticketNo: string;
  projectName: string;
  revision: number;
  needsDebug: boolean;
  constructionStaffId: string;
  debugStaffId: string;
  canComplete: boolean;
  job: { state: string; card: string; cardError?: string; name: string };
}
