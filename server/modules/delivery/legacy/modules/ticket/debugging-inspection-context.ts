import { constructionStateSchema } from '@shared/delivery-source/construction-execution';
import type { DebuggingInspectionContext } from '@shared/delivery-source/debugging-execution';

const INTERNAL_STAFF_TYPES = new Set([
  'internal_engineer', 'internal_service', 'grid_staff', 'construction_manager', 'hq_dispatcher',
]);

/** Resolve construction evidence on the server. A worker cannot supply this context. */
export function debuggingInspectionContext(input: {
  ticketId: string;
  needConstruction: boolean | null;
  constructionStaffType?: string | null;
  constructionExecution: unknown;
}): DebuggingInspectionContext {
  const constructionInternal = INTERNAL_STAFF_TYPES.has(input.constructionStaffType ?? '');
  if (input.needConstruction === false)
    return { constructionInternal, checklistStatus: 'not_applicable', files: [] };
  if (input.needConstruction !== true)
    return { constructionInternal, checklistStatus: 'unavailable', files: [] };
  const parsed = constructionStateSchema.safeParse(input.constructionExecution ?? {});
  if (!parsed.success)
    return { constructionInternal, checklistStatus: 'unavailable', files: [] };
  const state = parsed.data;
  const files = state.draft.files.checklist ?? [];
  if (files.some(file => !file.filePath.startsWith('construction/' + input.ticketId + '/')) || files.length > 2)
    return { constructionInternal, checklistStatus: 'unavailable', files: [] };
  if (files.length)
    return { constructionInternal, checklistStatus: 'available', files };
  // Every submission under the new policy is stamped in the construction command.
  // An unstamped, dated submission is evidence of the pre-policy contract.
  const submittedAt = state.submittedAt ?? state.completedAt;
  const legacy = !state.checklistPolicyVersion && !!submittedAt && Number.isFinite(Date.parse(submittedAt));
  return { constructionInternal, checklistStatus: legacy ? 'legacy' : 'missing', files: [] };
}
