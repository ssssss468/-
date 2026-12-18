import { z } from 'zod';
import { deliveryFieldValuesSchema, type AcceptanceRequirement } from './delivery-fields';
export const acceptanceCommand = z.object({
  action: z.enum(['save','submit']), revision: z.number().int().nonnegative(),
  files: deliveryFieldValuesSchema.shape.acceptanceFiles,
  note: z.string().trim().max(4000).default(''),
}).strict();
export interface AcceptanceDocument {
  ticketId: string; ticketNo: string; projectName: string | null;
  requirement: AcceptanceRequirement; assigneeName: string; revision: number;
  started?: boolean; state: 'pending' | 'complete'; canEdit: boolean; canSubmit?: boolean; submittedAt?: string;
  files: z.infer<typeof acceptanceCommand>['files']; note: string;
  hasDraft?: boolean;
  submissionHistory?: { submittedAt: string; files: z.infer<typeof acceptanceCommand>['files']; note: string }[];
}
