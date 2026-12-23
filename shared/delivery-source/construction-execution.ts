import { arrivalHistory, correctArrival } from './arrival-time';
import { briefingState } from './briefing';
import { z } from 'zod';
import { budgetItem, type BudgetItem } from './construction-budget-checklist';

const attachment = z
  .object({
    name: z.string().min(1).max(255),
    url: z
      .string()
      .max(3000)
      .refine((value) => /^https?:\/\//i.test(value)),
    filePath: z.string().max(2000),
  })
  .strict();
export const constructionDraftSchema = z
  .object({
    files: z.record(z.string(), z.array(attachment).max(100)).default({}),
    hiddenRecords: z
      .array(
        z
          .object({
            part: z.string().max(500),
            item: z.string().max(500),
            spec: z.string().max(500),
            quantity: z.string().max(50),
          })
          .strict(),
      )
      .max(1000)
      .default([]),
    progressPct: z.string().max(10).default(''),
    progressNote: z.string().max(4000).default(''),
    abnormalReason: z.enum(['', '业主方', '师傅方']).default(''),
  })
  .strict();
export type ConstructionDraft = z.infer<typeof constructionDraftSchema>;
export const constructionCustomerEvaluationSchema = z.object({
  submitterAccount: z.string().trim().max(255).default(''),
  submitterPhone: z.string().trim().max(50).default(''),
  submitterLoginProvider: z.string().trim().max(50).default(''),
  contactName: z.string().trim().max(255).default(''),
  contactPhone: z.string().trim().max(50).default(''),
  qualityRating: z.number().int().min(1).max(5).nullable().default(null),
  serviceRating: z.number().int().min(1).max(5).nullable().default(null),
  efficiencyRating: z.number().int().min(1).max(5).nullable().default(null),
  comment: z.string().trim().max(4000).default(''),
  additionalComment: z.string().trim().max(4000).default(''),
  signatureData: z.string().max(2000000).default(''),
  evaluationDate: z.string().trim().max(100).default(''),
  acceptanceNormal: z.enum(['', '是', '否']).default(''),
  acceptor: z.string().trim().max(255).default(''),
  acceptanceAt: z.string().trim().max(100).default(''),
  acceptanceResult: z.string().trim().max(4000).default(''),
  handoverNote: z.string().trim().max(4000).default(''),
  acceptanceMinutes: z.string().trim().max(20).default(''),
}).strict();
export type ConstructionCustomerEvaluation = z.infer<typeof constructionCustomerEvaluationSchema>;
const constructionReviewSchema = z.object({
  result: z.enum(['pending', 'approved', 'rejected']),
  reason: z.string().default(''),
  reviewer: z.string().nullable().default(null),
  at: z.string().nullable().default(null),
});
export const constructionReviewHistorySchema = z.object({
  submittedAt: z.string(),
  changedAt: z.string(),
  operator: z.string(),
  previous: constructionReviewSchema.nullable(),
  next: constructionReviewSchema,
});
export const constructionStateSchema = z
  .object({
    review: constructionReviewSchema.nullable().default(null),
    reviewHistory: z.array(constructionReviewHistorySchema).default([]),
    briefing: briefingState.default(() => briefingState.parse({})),
    draft: constructionDraftSchema.default(() => constructionDraftSchema.parse({})),
    draftSaves: z.array(z.object({
      savedAt: z.string(),
      revision: z.number().int().nonnegative(),
      appointmentAt: z.string().nullable().default(null),
      requirements: z.array(z.object({ key: z.string(), label: z.string() })).optional(),
      draft: constructionDraftSchema,
    })).default([]),
    arrivalHistory,
    submittedBudget: z.array(budgetItem).optional(),
    submissions: z.array(z.object({
      submittedAt: z.string(),
      sourceUrl: z.string(),
      budget: z.array(budgetItem),
      draft: constructionDraftSchema,
      review: constructionReviewSchema,
    })).default([]),
    signIn: z
      .object({
        time: z.string(),
        longitude: z.number(),
        latitude: z.number(),
        address: z.string().default(''),
      })
      .nullable()
      .default(null),
    submittedAt: z.string().nullable().default(null),
    checklistPolicyVersion: z.literal(1).optional(),
    completedAt: z.string().nullable().default(null),
    customerToken: z.string().nullable().default(null),
    customerReceivedAt: z.string().nullable().default(null),
    customerEvaluation: constructionCustomerEvaluationSchema.nullable().default(null),
    progress: z
      .array(z.object({ time: z.string(), pct: z.number(), note: z.string(), reason: z.string() }))
      .default([]),
  })
  .strict();
export type ConstructionState = z.infer<typeof constructionStateSchema>;
export const constructionCommandSchema = z.discriminatedUnion('action', [
  correctArrival,
  z.object({action:z.literal('qr'),revision:z.number().int().nonnegative()}).strict(),
  z
    .object({
      action: z.literal('appointment'),
      revision: z.number().int().nonnegative(),
      appointmentAt: z.iso.datetime({ offset: true }),
    })
    .strict(),
  z
    .object({
      action: z.literal('sign'),
      revision: z.number().int().nonnegative(),
      longitude: z.number().min(-180).max(180),
      latitude: z.number().min(-90).max(90),
    })
    .strict(),
  z
    .object({
      action: z.enum(['save', 'autosave', 'progress', 'submit']),
      revision: z.number().int().nonnegative(),
      draft: constructionDraftSchema,
    })
    .strict(),
]);
export type ConstructionCommand = z.infer<typeof constructionCommandSchema>;
export interface ConstructionRequirement {
  key: string;
  label: string;
  min: number;
  max: number;
  stage: 'execution' | 'process' | 'finish';
}
export interface ConstructionDocument {
  ticketId: string;
  revision: number;
  appointmentAt: string | null;
  state: ConstructionState;
  needsCustomer: boolean;
  customerIncludesAcceptance?: boolean;
  requirementsReady: boolean;
  requirements: ConstructionRequirement[];
  budgetItems: BudgetItem[];
  budgetError?: string;
}
export const CONSTRUCTION_STEPS = [
  ['appointment', '预约上门'],
  ['sign', '签到'],
  ['execution', '施工前影像'],
  ['process', '施工过程影像'],
  ['finish', '完工影像'],
  ['customer', '客户评价'],
] as const;
export type ConstructionStep = (typeof CONSTRUCTION_STEPS)[number][0];
export const CONSTRUCTION_BASE_REQUIREMENTS: ConstructionRequirement[] = [
  { key: 'before', label: '施工前现场现状图', min: 1, max: 2, stage: 'execution' },
  { key: 'panorama', label: '现场全景照', min: 1, max: 2, stage: 'finish' },
  { key: 'front', label: '设备正面照', min: 4, max: 4, stage: 'finish' },
  { key: 'angle', label: '设备左右45°照', min: 4, max: 4, stage: 'finish' },
  { key: 'route', label: '完工线路走向图', min: 1, max: 1, stage: 'finish' },
  { key: 'checklist', label: '施工检查清单', min: 1, max: 2, stage: 'finish' },
];
export interface CustomerAcceptanceView<T = ConstructionCustomerEvaluation> {
  ticketNo: string;
  projectName: string | null;
  createdAt?: string | null;
  resolvedAt?: string | null;
  serviceAddress?: string | null;
  parkingContact?: string | null;
  parkingContactPhone?: string | null;
  receivedAt: string | null;
  ready?: boolean;
  includesAcceptance?: boolean;
  evaluation?: T | null;
}

export interface CustomerSubmittedEvaluation<T = ConstructionCustomerEvaluation> {
  submitted: boolean;
  view: CustomerAcceptanceView<T> | null;
}
