import { normalizeDebugMode } from './debug-mode';

export interface DeliveryRequirementContext {
  needConstruction?: boolean | null;
  debugMode?: unknown;
  acceptanceRequirement?: string | null;
  constructionRequirement?: string | null;
  debugRequirement?: string | null;
}

/** Hide only explicitly inapplicable fields. Missing requirements remain visible. */
export function deliveryRequirementVisibility(context: DeliveryRequirementContext) {
  const debugMode = normalizeDebugMode(context.debugMode);
  return {
    construction: typeof context.needConstruction === 'boolean'
      ? context.needConstruction
      : context.constructionRequirement !== '无需施工',
    debugging: debugMode === null ? context.debugRequirement !== '无需调试' : debugMode !== 'none',
    acceptance: context.acceptanceRequirement !== 'none' && context.acceptanceRequirement !== '无需验收',
  };
}

const CONSTRUCTION_FIELDS = new Set([
  '施工服务商', '施工服务人员', '施工人员', '施工队', '施工服务商联系方式', '预期施工开始时间', '预期施工结束时间', '预期施工时间',
  '施工清单', '施工清单链接', '施工交底资料', '施工检查清单', '施工结果', '施工异常说明',
]);
const DEBUGGING_FIELDS = new Set(['调试服务商', '调试服务人员', '调试人员', '调试队', '调试服务商联系方式', '协助调试服务商', '协助调试人员', '调试交底资料']);
const ACCEPTANCE_FIELDS = new Set(['验收附件', '验收资料']);

export function isDeliveryFieldVisible(label: string, context: DeliveryRequirementContext) {
  const visible = deliveryRequirementVisibility(context);
  if (CONSTRUCTION_FIELDS.has(label)) return visible.construction;
  if (DEBUGGING_FIELDS.has(label)) return visible.debugging;
  if (ACCEPTANCE_FIELDS.has(label)) return visible.acceptance;
  return true;
}
