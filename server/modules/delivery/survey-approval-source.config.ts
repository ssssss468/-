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
  /** 施工交底资料/调试交底资料下拉选项（2026-12-14 暂定 A3 能力标签表；正式表创建后替换此坐标即可）。 */
  projectLists: { base: 'VswwbhMI8ajShCsrhzpcjBHbnve', table: 'tbliOzHmCxraDTHI' },
} as const;
