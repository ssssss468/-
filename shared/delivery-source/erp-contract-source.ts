import { normalizeDebugMode } from './debug-mode';
import { z } from 'zod';

export const erpContractSourceSchema = z.object({
  system: z.literal('kingdee'),
  formId: z.literal('CRM_Contract'),
  recordId: z.string().regex(/^\d+$/),
  contractNo: z.string().trim().min(1).max(200),
  constructionValue: z.string().max(100),
  debuggingValue: z.string().max(100),
  acceptanceValue: z.string().max(100),
  fetchedAt: z.string().datetime(),
}).strict();

export type ErpContractSource = z.infer<typeof erpContractSourceSchema>;

export function mapErpContractRequirements(raw: Pick<ErpContractSource, 'constructionValue' | 'debuggingValue' | 'acceptanceValue'>) {
  const issues: string[] = [];
  const construction = raw.constructionValue.trim();
  const debugging = raw.debuggingValue.trim();
  const acceptance = raw.acceptanceValue.trim();
  const needConstruction = construction === '0' ? true : construction === '1' ? false : null;
  const debugMode = debugging === '0' ? 'onsite' as const : debugging === '1' ? 'none' as const : null;
  const acceptanceRequirement = acceptance === '0' ? 'online' as const : acceptance === '2' ? 'none' as const : null;
  if (needConstruction === null)
    issues.push(construction ? 'ERP施工要求选项尚未核实' : 'ERP施工要求为空');
  if (debugMode === null)
    issues.push(debugging ? 'ERP调试要求选项尚未核实' : 'ERP调试要求为空');
  if (acceptanceRequirement === null)
    issues.push(acceptance === '1' ? 'ERP验收要求为“线下验收”，尚未明确客户模板或我方模板'
      : acceptance ? 'ERP验收要求选项尚未核实' : 'ERP验收要求为空');
  return { needConstruction, debugMode, acceptanceRequirement, issues };
}

export function erpContractRequirementIssues(
  source: { erpSource?: ErpContractSource; acceptanceRequirement?: string | null },
  stored?: { needConstruction: boolean; debugMode: string },
) {
  if (!source.erpSource) return [];
  const mapping = mapErpContractRequirements(source.erpSource);
  // 2026-12-16: incomplete/unspecified ERP branches no longer block creation.
  // Keep raw values and nulls; only reject conflicts with a known source value.
  const issues: string[] = [];
  if (mapping.acceptanceRequirement !== null && source.acceptanceRequirement !== mapping.acceptanceRequirement)
    issues.push('合同验收要求与ERP原始来源不一致，请重新选择合同同步');
  if (stored && mapping.needConstruction !== null && stored.needConstruction !== mapping.needConstruction)
    issues.push('合同施工要求与ERP原始来源不一致，请重新选择合同同步');
  if (stored && mapping.debugMode !== null && normalizeDebugMode(stored.debugMode) !== mapping.debugMode)
    issues.push('合同调试要求与ERP原始来源不一致，请重新选择合同同步');
  return issues;
}
