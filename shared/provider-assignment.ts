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
    constructionProviderId: z.uuid('请选择施工服务商'),
    constructionStaffId: z.uuid('请选择施工服务商'),
    debugProviderId: z.union([z.uuid(), z.literal('')]).default(''),
    debugStaffId: z.union([z.uuid(), z.literal('')]).default(''),
    constructionChecklistUrl: z
      .string()
      .trim()
      .min(1, '请填写施工清单')
      .max(3000)
      .refine((v) => /^https?:\/\//i.test(v), '施工清单请填写 http(s) 链接'),
    /** 施工交底资料多选（选项 id）；旧客户端仍可只传 constructionProjectList 单值。 */
    constructionProjectListIds: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
    /** 施工交底资料（页面字段名 2026-12-15 由「施工项目清单」改名；存储键不变。选项取交底资料文档）。 */
    constructionProjectListUrl: z.url({ protocol: /^https?$/ }).max(3000).optional(),
    constructionProjectList: z.string().trim().min(1, '请选择施工交底资料').max(200).optional(),
    /** 调试交底资料（页面字段名 2026-12-15 由「调试项目清单」改名；存储键不变。需调试时必填，未选调试服务商必须为空）。 */
    debugProjectListUrl: z.url({ protocol: /^https?$/ }).max(3000).optional(),
    debugProjectList: z.union([z.string().trim().max(200), z.literal('')]).default(''),
    debugProjectListIds: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
    revision: z.number().int().nonnegative(),
  })
  .strict()
  .superRefine((value, context) => {
    if (!value.constructionProjectListIds?.length && !value.constructionProjectList) {
      context.addIssue({
        code: 'custom',
        path: ['constructionProjectList'],
        message: '请选择施工交底资料',
      });
    }
  });
export type ProviderAssignmentRequest = z.infer<typeof providerAssignmentSchema>;
export interface ProviderBriefingFile {
  id: string;
  name: string;
  url: string;
}

export interface ProviderAssignmentDocument {
  needConstruction?: boolean | null;
  selectedStaff: {
    id: string;
    name: string;
    staffType?: string | null;
    providerId?: string | null;
    providerName?: string | null;
  }[];
  ticketNo: string;
  projectName: string;
  revision: number;
  needsDebug: boolean;
  constructionStaffId: string;
  debugStaffId: string;
  constructionChecklistUrl: string;
  constructionProjectListUrl?: string;
  constructionProjectList: string;
  constructionProjectLists: ProviderBriefingFile[];
  debugProjectListUrl?: string;
  debugProjectList: string;
  debugProjectLists?: ProviderBriefingFile[];
  debugExternal?: boolean;
  canComplete: boolean;
  job: { state: string; card: string; cardError?: string; name: string };
}
