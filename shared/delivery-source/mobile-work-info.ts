/** Mobile read-only work information, explicitly requested by the product specification. */
export interface MobileWorkInfo {
 surveyTicketNo:string|null;
 surveyAttachments:{name:string;url:string}[];
 parkingContact:string|null;
 plannedConstructionStart:string|null;
 plannedConstructionEnd:string|null;
 constructionStaffName:string|null;
 debugRequirement:string|null;
 /** 服务商确认页回填的三个字段，2026-12-15 用户要求施工人员在执行工单可见。 */
 constructionChecklistUrl:string|null;
 constructionProjectListUrl?:string|null;
 constructionProjectList:string|null;
 debugProjectListUrl?:string|null;
 debugProjectList:string|null;
}
