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
