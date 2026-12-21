export interface SurveyApprovalReference {
  recordId: string;
  applicationNo: string;
  url: string | null;
  flowName: string;
  status: string;
  opportunityId: string;
  opportunityName: string;
  opportunityNo: string;
}
export interface SurveyApprovalResult {
  contractNo: string;
  state: 'matched' | 'order_not_found' | 'opportunity_missing' | 'not_found' | 'ambiguous' | 'unavailable';
  message: string;
  approvals: SurveyApprovalReference[];
}

export type SurveyApprovalState = SurveyApprovalResult['state'];

export function relatedSurveyApprovalDetail(result?: SurveyApprovalResult | null): string {
  if (!result) return '暂无关联勘察单';
  switch (result.state) {
    case 'matched':
      return result.approvals.map(approval => approval.applicationNo || '勘察单号缺失').join('、') || '暂无关联勘察单';
    case 'order_not_found':
    case 'opportunity_missing':
    case 'not_found':
      return '暂无关联勘察单';
    case 'ambiguous':
      return '关联信息歧义，请核对来源';
    case 'unavailable':
      return '源数据暂不可读取';
  }
}

export function relatedSurveyApprovalItems(result?: SurveyApprovalResult | null) {
  if (result?.state !== 'matched') return [];
  return result.approvals.map(approval => {
    const text = [
      approval.applicationNo || '勘察单号缺失',
      approval.status || null,
      approval.flowName || null,
    ].filter(Boolean).join(' · ');
    return { text, url: approval.url || undefined };
  });
}
