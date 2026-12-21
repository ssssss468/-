import type { DebuggingInspectionContext } from '@shared/delivery-source/debugging-execution';

const INTERNAL_STAFF_TYPES = new Set([
  'internal_engineer', 'internal_service', 'grid_staff', 'construction_manager', 'hq_dispatcher',
]);

/** Resolve the construction checklist configured on the ticket. A worker cannot supply this context. */
export function debuggingInspectionContext(input: {
  needConstruction: boolean | null;
  constructionStaffType?: string | null;
  constructionChecklistUrl?: string | null;
}): DebuggingInspectionContext {
  const constructionInternal = INTERNAL_STAFF_TYPES.has(input.constructionStaffType ?? '');
  if (input.needConstruction === false)
    return { constructionInternal, checklistStatus: 'not_applicable', files: [] };
  if (input.needConstruction !== true)
    return { constructionInternal, checklistStatus: 'unavailable', files: [] };
  const url = input.constructionChecklistUrl?.trim() ?? '';
  if (!/^https?:\/\//i.test(url))
    return { constructionInternal, checklistStatus: 'missing', files: [] };
  return {
    constructionInternal,
    checklistStatus: 'available',
    files: [{ name: '点击查看文档', url, filePath: 'ticket-construction-checklist' }],
  };
}
