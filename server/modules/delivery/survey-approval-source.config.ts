/** Read-only coordinates verified from the two user supplied BaseApp/Base pages. */
export const SURVEY_APPROVAL_SOURCES = {
  crmOrders: { base: 'Ltr8bojQVasP7lscpSdchdwZndg', table: 'tbl0vuRmxyQXgiWC' },
  crmOpportunities: { base: 'Ltr8bojQVasP7lscpSdchdwZndg', table: 'tbl2xnQ5ngxN9hkA' },
  surveyApprovals: { base: 'VswwbhMI8ajShCsrhzpcjBHbnve', table: 'tbltf8sZJbSGhZl0' },
  /** CRM Base「合同」表，交付建单的销售合同下拉直接取这里。 */
  erpContracts: { base: 'Ltr8bojQVasP7lscpSdchdwZndg', table: 'tbl49ATfgTedCzwq' },
} as const;
