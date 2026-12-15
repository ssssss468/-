/** Read-only coordinates verified from the two user supplied BaseApp/Base pages. */
export const SURVEY_APPROVAL_SOURCES = {
  crmOrders: { base: 'Ltr8bojQVasP7lscpSdchdwZndg', table: 'tbl0vuRmxyQXgiWC' },
  crmOpportunities: { base: 'Ltr8bojQVasP7lscpSdchdwZndg', table: 'tbl2xnQ5ngxN9hkA' },
  surveyApprovals: { base: 'VswwbhMI8ajShCsrhzpcjBHbnve', table: 'tbltf8sZJbSGhZl0' },
  /** CRM Base「合同」表，交付建单的销售合同下拉直接取这里。 */
  erpContracts: { base: 'Ltr8bojQVasP7lscpSdchdwZndg', table: 'tbl49ATfgTedCzwq' },
  /** 施工管理组工作台底表：A1 服务商档案（服务商确认页第一级下拉数据源）。 */
  providerArchive: { base: 'VswwbhMI8ajShCsrhzpcjBHbnve', table: 'tbli5zmdEcO7A6mN' },
  /** 施工管理组工作台底表：A5 服务商联系人（服务商确认页第二级人员下拉数据源）。 */
  providerContacts: { base: 'VswwbhMI8ajShCsrhzpcjBHbnve', table: 'tblkpYhWlXsiz8jN' },
  /** A3 能力标签历史坐标，交底资料已改读飞书文档。 */
  projectLists: { base: 'VswwbhMI8ajShCsrhzpcjBHbnve', table: 'tbliOzHmCxraDTHI' },
} as const;

// 施工与调试共用飞书「交底资料」文档。
export const BRIEFING_DOCUMENT = 'YkYyd6HPGofCe3xeFc2c3YzrnCd';
