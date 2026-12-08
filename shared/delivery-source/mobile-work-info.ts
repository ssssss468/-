/** Mobile read-only work information, explicitly requested by the product specification. */
export interface MobileWorkInfo {
 surveyTicketNo:string|null;
 surveyAttachments:{name:string;url:string}[];
 parkingContact:string|null;
 plannedConstructionStart:string|null;
 plannedConstructionEnd:string|null;
 constructionStaffName:string|null;
 debugRequirement:string|null;
}
