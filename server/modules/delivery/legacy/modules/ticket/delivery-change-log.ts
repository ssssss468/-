import {
  ACCEPTANCE_REQUIREMENT_LABELS,
  type ContractDeliverySource,
  type DeliveryFieldValues,
} from '@shared/delivery-source/api.interface';

const FIELD_LABELS = {
  serviceLevel: '服务等级',
  province: '省',
  city: '市',
  district: '区',
  serviceAddress: '服务地址',
  longitude: '经度',
  latitude: '纬度',
  operatorInfo: '运营方/管理方',
  operatorPhone: '运营方/使用方联系方式',
  parkingContact: '车场联系人',
  parkingContactPhone: '车场联系人联系方式',
  plannedConstructionStart: '预期施工开始时间',
  plannedConstructionEnd: '预期施工结束时间',
  serviceMaterialCode: '服务物料编码',
} as const;

const show = (value: unknown): string =>
  value === null || value === undefined || value === '' ? '未填写' : String(value).slice(0, 1000);

/** Field audit text excludes storage URLs, access tokens and platform person IDs. */
export function describeDeliveryChanges(
  before: DeliveryFieldValues,
  after: DeliveryFieldValues,
): string {
  const lines: string[] = [];
  for (const key of Object.keys(FIELD_LABELS) as Array<keyof typeof FIELD_LABELS>) {
    if (before[key] !== after[key])
      lines.push(`${FIELD_LABELS[key]}：${show(before[key])} → ${show(after[key])}`);
  }
  if (before.projectManagerStaffId !== after.projectManagerStaffId)
    lines.push('项目负责人：按服务地址重新匹配网格');
  if (before.debugStaffId !== after.debugStaffId)
    lines.push(
      '调试服务商：' +
        (!after.debugStaffId ? '取消指定' : before.debugStaffId ? '重新指定' : '已指定'),
    );
  if (
    JSON.stringify([...before.subsystemIds].sort()) !==
    JSON.stringify([...after.subsystemIds].sort())
  )
    lines.push(
      before.subsystemIds.length === after.subsystemIds.length
        ? `调整关联子系统（关联数量：${after.subsystemIds.length} 个）`
        : `关联子系统：由 ${before.subsystemIds.length} 个调整为 ${after.subsystemIds.length} 个`,
    );
  if (
    JSON.stringify(
      [...before.subsystemCounts].sort((a, b) => a.subsystemId.localeCompare(b.subsystemId)),
    ) !==
    JSON.stringify(
      [...after.subsystemCounts].sort((a, b) => a.subsystemId.localeCompare(b.subsystemId)),
    )
  )
    lines.push('更新关联子系统的车场数、通道数');
  const beforeFiles = new Set(before.acceptanceFiles.map((file) => file.filePath));
  const afterFiles = new Set(after.acceptanceFiles.map((file) => file.filePath));
  for (const file of after.acceptanceFiles)
    if (!beforeFiles.has(file.filePath)) lines.push('新增验收附件：' + file.name);
  for (const file of before.acceptanceFiles)
    if (!afterFiles.has(file.filePath)) lines.push('移除验收附件：' + file.name);
  if (JSON.stringify(before.constructionDraft) !== JSON.stringify(after.constructionDraft))
    lines.push('保存施工执行草稿（未提交）');
  return lines.length ? '修改工单信息\n' + lines.join('\n') : '保存工单信息（无字段变更）';
}

export function describeContractSourceChanges(
  before: ContractDeliverySource,
  after: ContractDeliverySource,
): string {
  const lines: string[] = [];
  if (before.salesUserId !== after.salesUserId)
    lines.push(
      '销售员：' + (!after.salesUserId ? '取消指定' : before.salesUserId ? '重新指定' : '已指定'),
    );
  if ((before.salesName ?? '') !== (after.salesName ?? ''))
    lines.push(`销售员姓名：${show(before.salesName ?? '')} → ${show(after.salesName ?? '')}`);
  if (before.serviceLevel !== after.serviceLevel)
    lines.push(`服务等级：${show(before.serviceLevel)} → ${show(after.serviceLevel)}`);
  if (before.surveyTicketNo !== after.surveyTicketNo)
    lines.push(`勘察单号：${show(before.surveyTicketNo)} → ${show(after.surveyTicketNo)}`);
  if (before.acceptanceRequirement !== after.acceptanceRequirement)
    lines.push(
      `验收要求：${before.acceptanceRequirement ? ACCEPTANCE_REQUIREMENT_LABELS[before.acceptanceRequirement] : '未填写'} → ${after.acceptanceRequirement ? ACCEPTANCE_REQUIREMENT_LABELS[after.acceptanceRequirement] : '未填写'}`,
    );
  return lines.length ? '维护合同来源信息\n' + lines.join('\n') : '保存合同来源信息（无字段变更）';
}
