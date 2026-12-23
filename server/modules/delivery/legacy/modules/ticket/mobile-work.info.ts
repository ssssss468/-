import { debugModeLabel } from '@shared/delivery-source/debug-mode';
import { constructionStateSchema } from '@shared/delivery-source/construction-execution';
import {
  ACCEPTANCE_REQUIREMENT_LABELS,
  resolveConstructionBriefingFiles,
  resolveDebugBriefingFiles,
  type DeliveryFieldDocument,
} from '@shared/delivery-source/delivery-fields';
import type { DebuggingState } from '@shared/delivery-source/debugging-execution';
import { relatedSurveyApprovalDetail, relatedSurveyApprovalItems, type SurveyApprovalResult } from '@shared/delivery-source/survey-approvals';
import type { DeliveryDetailField } from '@shared/delivery-source/readonly-details';
import { isExternalWorkDetailField, type MobileWorkInfo, type MobileWorkRecord } from '@shared/delivery-source/mobile-work-info';
import type { TicketRow } from './ticket-support.service';

/** 外部施工/调试人员只保留白名单字段，隐藏其余工单信息。 */
export function restrictMobileWorkInfoForExternal(info: MobileWorkInfo): MobileWorkInfo {
  const readonlyDetails = info.readonlyDetails ? {
    ...info.readonlyDetails,
    sections: info.readonlyDetails.sections
      .map(section => ({
        ...section,
        fields: section.fields.filter(field => isExternalWorkDetailField(field.label)),
      }))
      .filter(section => section.fields.length > 0),
    materialRows: [],
  } : undefined;
  return {
    ...info,
    externalRestricted: true,
    readonlyDetails,
    contractNo: null,
    salesUserId: null,
    materialRows: [],
    longitude: null,
    latitude: null,
    projectManagerName: null,
    serviceLevel: null,
    constructionStaffName: null,
    debugStaffName: null,
    assistDebugStaffName: null,
    constructionTeamName: null,
    constructionContactPhone: null,
    debugTeamName: null,
    debugContactPhone: null,
    subsystems: [],
    subsystemDetails: [],
    records: [],
  };
}

export const debugRequirements: Record<string, string> = {
  none: '无需调试',
  remote: '需调试',
  onsite: '需调试',
};

export function mobileWorkStaffIds(row: TicketRow, values: DeliveryFieldDocument['values']) {
  return {
    construction: values.constructionStaffId || (row.currentNode === 'construction' ? row.handlerStaffId : null),
    debugging: values.debugStaffId || (row.currentNode === 'debugging' ? row.handlerStaffId : null),
  };
}

export function mobileWorkInfo(
  row: TicketRow,
  doc: DeliveryFieldDocument,
  staffNames: ReadonlyMap<string, string>,
  submissions: { debugging?: DebuggingState; canViewAcceptanceFiles: boolean; surveyApproval?: SurveyApprovalResult | null },
): MobileWorkInfo {
  const { values } = doc;
  const ids = mobileWorkStaffIds(row, values);
  const { debugging, canViewAcceptanceFiles } = submissions;
  const construction = constructionStateSchema.safeParse(row.constructionExecution ?? {}).data;
  const records: MobileWorkRecord[] = [];
  const addRecord = (
    label: string,
    submittedAt: string | null,
    files: MobileWorkRecord['files'] = [],
  ) => {
    records.push({ label, submittedAt, files: files.map(({ name, url }) => ({ name, url })) });
  };

  if (construction?.briefing.submittedAt) {
    addRecord('项目交底', construction.briefing.submittedAt, construction.briefing.files);
  }
  if (construction?.briefing.signature) {
    const { signedAt, file } = construction.briefing.signature;
    addRecord('交底签字确认', signedAt, [file]);
  }
  if (construction?.submittedAt) {
    addRecord('完工影像提交', construction.submittedAt,
      Object.values(construction.draft.files).flat());
  }
  if (debugging?.done.includes('inspection')) addRecord('现场核查已提交', null);
  if (debugging?.done.includes('devices')) {
    const files = Object.entries(debugging.draft.files)
      .filter(([key]) => key === 'debugInspection' || key.startsWith('sub:'))
      .flatMap(([, files]) => files);
    addRecord('设备调试已提交', null, files);
  }
  if (debugging?.done.includes('training')) {
    addRecord('客户培训已提交', null, debugging.draft.files.training);
  }
  if (debugging?.receiptAt) addRecord('调试回单', debugging.receiptAt);
  if (debugging?.customerAt) addRecord('调试客户评价', debugging.customerAt);
  if (row.currentNode === 'acceptance' && row.status === 'completed' && row.acceptAt) {
    addRecord('验收提交', row.acceptAt.toISOString(), canViewAcceptanceFiles ? values.acceptanceFiles : []);
  }

  const surveyField: DeliveryDetailField | null = submissions.surveyApproval === undefined ? null : {
    key: 'relatedSurvey',
    label: '关联勘察单',
    value: relatedSurveyApprovalDetail(submissions.surveyApproval),
    ...(relatedSurveyApprovalItems(submissions.surveyApproval).length ? {
      items: relatedSurveyApprovalItems(submissions.surveyApproval),
    } : {}),
  };
  return {
    readonlyDetails: doc.readonlyDetails ? {
      ...doc.readonlyDetails,
      sections: doc.readonlyDetails.sections.map(section => section.key === 'base' ? {
        ...section,
        fields: surveyField ? [
          ...section.fields.filter(field => field.key !== surveyField.key),
          surveyField,
        ] : section.fields,
      } : section),
    } : undefined,
    contractNo: doc.contractNo,
    contractName: doc.contractName ?? null,
    salesName: doc.salesDisplayName || doc.source.salesName || null,
    salesUserId: doc.source.salesUserId || null,
    materialRows: doc.materialRows,
    longitude: values.longitude,
    latitude: values.latitude,
    operatorInfo: values.operatorInfo || null,
    parkingContact: values.parkingContact || row.contactName || null,
    parkingContactPhone: values.parkingContactPhone || row.contactPhone || null,
    plannedConstructionStart: values.plannedConstructionStart || null,
    plannedConstructionEnd: values.plannedConstructionEnd || null,
    constructionStaffName: doc.providerStaffNames
      ? doc.providerStaffNames.constructionStaffName
      : ids.construction ? staffNames.get(ids.construction) ?? null : null,
    debugStaffName: doc.providerStaffNames
      ? doc.providerStaffNames.debugStaffName
      : ids.debugging ? staffNames.get(ids.debugging) ?? null : null,
    assistDebugStaffName: doc.providerStaffNames
      ? doc.providerStaffNames.assistDebugStaffName
      : values.assistDebugStaffId ? staffNames.get(values.assistDebugStaffId) ?? null : null,
    constructionTeamName: doc.providerStaffNames?.constructionTeamName ?? null,
    constructionContactPhone: doc.providerStaffNames?.constructionContactPhone ?? null,
    debugTeamName: doc.providerStaffNames?.debugExternal ? doc.providerStaffNames.debugTeamName : null,
    debugContactPhone: doc.providerStaffNames?.debugExternal ? doc.providerStaffNames.debugContactPhone : null,
    debugExternal: doc.providerStaffNames?.debugExternal ?? false,
    projectManagerName: doc.projectManagerName,
    serviceLevel: values.serviceLevel || doc.source.serviceLevel || null,
    constructionRequirement: doc.needConstruction === null ? null : doc.needConstruction ? '需施工' : '无需施工',
    debugRequirement: debugModeLabel(doc.debugMode) || null,
    acceptanceRequirement: doc.source.acceptanceRequirement
      ? ACCEPTANCE_REQUIREMENT_LABELS[doc.source.acceptanceRequirement]
      : null,
    constructionChecklistUrl: values.constructionChecklistUrl || null,
    constructionProjectListUrl: values.constructionProjectListUrl || null,
    constructionProjectList: values.constructionProjectList || null,
    constructionProjectLists: resolveConstructionBriefingFiles(values),
    debugProjectListUrl: values.debugProjectListUrl || null,
    debugProjectList: values.debugProjectList || null,
    debugProjectLists: resolveDebugBriefingFiles(values),
    subsystems: doc.subsystems.map(({ name }) => name),
    subsystemDetails: doc.subsystems.map(({ id, name, number, softwareSystem, channelCount, parkingSpaceCount, parkcode, sourceParkcode, systemSoftware }) => ({
      id, name, number, softwareSystem, channelCount, parkingSpaceCount, parkcode, sourceParkcode, systemSoftware,
    })),
    records,
  };
}
