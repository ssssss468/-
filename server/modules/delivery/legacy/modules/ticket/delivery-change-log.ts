import {
  ACCEPTANCE_REQUIREMENT_LABELS,
  type ContractDeliverySource,
  type DeliveryFieldValues,
} from '@shared/delivery-source/api.interface';
import { buildTicketAudit, type TicketAuditChange } from '@shared/delivery-source/ticket-audit';

const show = (value: unknown): string =>
  value === null || value === undefined || value === '' ? '未填写' : String(value).slice(0, 1000);

const nameList = (files: Array<{ name: string }>): string =>
  files.length ? files.map(file => file.name).join('、') : '无';

const countText = (value: number | null | undefined): string =>
  value === null || value === undefined ? '未填写' : String(value);

/** Field audit text excludes storage URLs, access tokens and platform person IDs. */
export function buildDeliveryFieldChanges(
  before: DeliveryFieldValues,
  after: DeliveryFieldValues,
  staffNames: Record<string, string> = {},
): TicketAuditChange[] {
  const changes: TicketAuditChange[] = [];
  const push = (field: string, left: unknown, right: unknown) => {
    const from = show(left);
    const to = show(right);
    if (from !== to) changes.push({ field, before: from, after: to });
  };
  const person = (id: string): string => (id ? staffNames[id] || '已指定' : '未指定');

  push('服务等级', before.serviceLevel, after.serviceLevel);
  push('省', before.province, after.province);
  push('市', before.city, after.city);
  push('区', before.district, after.district);
  push('街道', before.town, after.town);
  push('服务地址', before.serviceAddress, after.serviceAddress);
  push('经度', before.longitude, after.longitude);
  push('纬度', before.latitude, after.latitude);
  push('运营/使用方', before.operatorInfo, after.operatorInfo);
  push('运营方/使用方联系方式', before.operatorPhone, after.operatorPhone);
  push('现场联系人', before.parkingContact, after.parkingContact);
  push('现场联系人联系方式', before.parkingContactPhone, after.parkingContactPhone);
  push('预期施工开始时间', before.plannedConstructionStart, after.plannedConstructionStart);
  push('预期施工结束时间', before.plannedConstructionEnd, after.plannedConstructionEnd);
  push('服务物料编码', before.serviceMaterialCode, after.serviceMaterialCode);
  push('施工清单', before.constructionChecklistUrl, after.constructionChecklistUrl);
  push('施工交底资料',
    nameList([...before.constructionProjectLists, ...(before.constructionProjectListUrl ? [{ name: before.constructionProjectList || before.constructionProjectListUrl }] : [])]),
    nameList([...after.constructionProjectLists, ...(after.constructionProjectListUrl ? [{ name: after.constructionProjectList || after.constructionProjectListUrl }] : [])]));
  push('调试交底资料',
    nameList([...before.debugProjectLists, ...(before.debugProjectListUrl ? [{ name: before.debugProjectList || before.debugProjectListUrl }] : [])]),
    nameList([...after.debugProjectLists, ...(after.debugProjectListUrl ? [{ name: after.debugProjectList || after.debugProjectListUrl }] : [])]));
  if (before.projectManagerStaffId !== after.projectManagerStaffId)
    changes.push({
      field: '项目负责人',
      before: person(before.projectManagerStaffId),
      after: person(after.projectManagerStaffId),
    });
  if (before.constructionStaffId !== after.constructionStaffId)
    changes.push({
      field: '施工服务商',
      before: person(before.constructionStaffId),
      after: person(after.constructionStaffId),
    });
  if (before.debugStaffId !== after.debugStaffId)
    changes.push({
      field: '调试服务商',
      before: person(before.debugStaffId),
      after: person(after.debugStaffId),
    });
  if (before.assistDebugStaffId !== after.assistDebugStaffId)
    changes.push({
      field: '协助调试服务商',
      before: person(before.assistDebugStaffId),
      after: person(after.assistDebugStaffId),
    });
  if (JSON.stringify([...before.subsystemIds].sort()) !== JSON.stringify([...after.subsystemIds].sort()))
    changes.push({
      field: '关联子系统',
      before: `${before.subsystemIds.length} 个`,
      after: `${after.subsystemIds.length} 个`,
    });
  for (const entry of after.subsystemCounts) {
    const previous = before.subsystemCounts.find(item => item.subsystemId === entry.subsystemId);
    const label = entry.subsystemId;
    if ((previous?.parkingSpaceCount ?? null) !== (entry.parkingSpaceCount ?? null))
      changes.push({
        field: `车位数（${label}）`,
        before: countText(previous?.parkingSpaceCount ?? null),
        after: countText(entry.parkingSpaceCount ?? null),
      });
    if ((previous?.channelCount ?? null) !== (entry.channelCount ?? null))
      changes.push({
        field: `通道数（${label}）`,
        before: countText(previous?.channelCount ?? null),
        after: countText(entry.channelCount ?? null),
      });
  }
  if (JSON.stringify(before.acceptanceFiles) !== JSON.stringify(after.acceptanceFiles)) {
    const beforeFiles = new Set(before.acceptanceFiles.map(file => file.filePath));
    const afterFiles = new Set(after.acceptanceFiles.map(file => file.filePath));
    for (const file of after.acceptanceFiles)
      if (!beforeFiles.has(file.filePath))
        changes.push({ field: '验收附件', before: '无', after: '新增 ' + file.name });
    for (const file of before.acceptanceFiles)
      if (!afterFiles.has(file.filePath))
        changes.push({ field: '验收附件', before: '已上传 ' + file.name, after: '移除' });
  }
  if (JSON.stringify(before.constructionDraft) !== JSON.stringify(after.constructionDraft))
    changes.push({
      field: '施工执行草稿',
      before: before.constructionDraft ? '已保存' : '未保存',
      after: after.constructionDraft ? '已保存' : '未保存',
    });
  return changes;
}

export function describeDeliveryChanges(
  before: DeliveryFieldValues,
  after: DeliveryFieldValues,
  staffNames: Record<string, string> = {},
): string {
  const changes = buildDeliveryFieldChanges(before, after, staffNames);
  return buildTicketAudit(changes.length ? '修改工单信息' : '保存工单信息（无字段变更）', changes);
}

export function describeContractSourceChanges(
  before: ContractDeliverySource,
  after: ContractDeliverySource,
): string {
  const changes: TicketAuditChange[] = [];
  const push = (field: string, left: unknown, right: unknown) => {
    const from = show(left);
    const to = show(right);
    if (from !== to) changes.push({ field, before: from, after: to });
  };
  if (before.salesUserId !== after.salesUserId)
    changes.push({
      field: '销售员',
      before: before.salesUserId ? before.salesName || '已指定' : '未指定',
      after: after.salesUserId ? after.salesName || '已指定' : '未指定',
    });
  push('销售员姓名', before.salesName ?? '', after.salesName ?? '');
  push('服务等级', before.serviceLevel, after.serviceLevel);
  push('勘察单号', before.surveyTicketNo, after.surveyTicketNo);
  push('验收要求',
    before.acceptanceRequirement ? ACCEPTANCE_REQUIREMENT_LABELS[before.acceptanceRequirement] : '',
    after.acceptanceRequirement ? ACCEPTANCE_REQUIREMENT_LABELS[after.acceptanceRequirement] : '');
  push('ERP订单交货地点', before.deliveryAddress, after.deliveryAddress);
  return buildTicketAudit(changes.length ? '维护合同来源信息' : '保存合同来源信息（无字段变更）', changes);
}
