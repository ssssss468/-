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
    constructionChecklistUrl: z
      .string()
      .trim()
      .min(1, '请填写施工清单')
      .max(3000)
      .refine((v) => /^https?:\/\//i.test(v), '施工清单请填写 http(s) 链接'),
    /** 施工项目清单（单选，选项取施工管理后台底表；暂用能力标签表坐标，后续换表只改配置）。 */
    constructionProjectList: z.string().trim().min(1, '请选择施工项目清单').max(200),
    /** 调试项目清单（需调试时必填，未选调试服务商必须为空）。 */
    debugProjectList: z.union([z.string().trim().max(200), z.literal('')]).default(''),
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
  constructionChecklistUrl: string;
  constructionProjectList: string;
  debugProjectList: string;
  canComplete: boolean;
  job: { state: string; card: string; cardError?: string; name: string };
}
