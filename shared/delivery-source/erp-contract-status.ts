/** 金蝶 CRM_Contract 单据状态（FDocumentStatus）取值：仅 C（已审核/通过）的合同可用于建单。 */
export const ERP_CONTRACT_APPROVED_STATUS = 'C';

export const ERP_CONTRACT_STATUS_LABELS: Record<string, string> = {
  Z: '暂存',
  A: '创建',
  B: '审核中',
  C: '通过',
  D: '重新审核',
};

export function isErpContractApproved(status: string | null | undefined): boolean {
  return String(status ?? '').trim().toUpperCase() === ERP_CONTRACT_APPROVED_STATUS;
}

export function erpContractStatusLabel(status: string | null | undefined): string {
  const key = String(status ?? '').trim().toUpperCase();
  if (!key) return '未知状态';
  return ERP_CONTRACT_STATUS_LABELS[key] ?? `未识别状态(${key})`;
}

/** 非通过状态返回提示文案，通过返回 null。 */
export function erpContractStatusRejectMessage(status: string | null | undefined): string | null {
  if (isErpContractApproved(status)) return null;
  return `该ERP销售合同当前状态为「${erpContractStatusLabel(status)}」，仅状态为【通过】的ERP销售合同可选择`;
}
