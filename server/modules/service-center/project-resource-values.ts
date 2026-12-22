import type { FieldDefinition } from '@shared/api.interface';
import { ids, text, type BaseRow } from './base-value';
const field = (
  key: string,
  type: FieldDefinition['type'] = 'text',
): FieldDefinition => ({ key, label: key, type });
export const SUBSYSTEM_FIELDS: FieldDefinition[] = [
  field('子系统编号'),
  field('子系统名称'),
  field('服务地址'),
  field('经度'),
  field('纬度'),
  field('软件系统'),
  field('车位数'),
  field('通道数'),
  field('业务系统名称'),
  field('业务系统parkcode'),
  field('软件类型'),
  field('解决方案标签', 'multiSelect'),
  field('来源parkcode'),
  field('实例核实状态'),
  field('授权有效期', 'date'),
  field('创建时间'),
  field('创建人'),
  field('备注'),
];
export const RESPONSIBILITY_FIELDS: FieldDefinition[] = [
  field('服务责任名称'),
  field('服务责任编号'),
  field('责任类型'),
  field('责任状态'),
  field('我方责任口径'),
  field('资料核实状态'),
  field('合同号'),
  field('覆盖范围说明'),
  field('服务开始日期', 'date'),
  field('服务结束日期', 'date'),
  field('包含服务', 'multiSelect'),
  field('不包含事项'),
  field('费用边界'),
  field('服务要求'),
  field('周期服务要求'),
  field('实际执行方式'),
  { ...field('执行服务商', 'link'), target: 'providers', multiple: true },
  field('起算规则'),
  field('条款依据'),
  field('终止日期', 'date'),
  field('终止依据'),
  field('到期衔接状态'),
  field('合同服务条款', 'link'),
  field('条款版本'),
  field('记录来源'),
  field('触发类型'),
  field('触发日期', 'date'),
  field('来源系统'),
  field('来源事件ID'),
  field('批次号'),
  field('出库单号'),
  field('起算事件及凭据'),
  field('服务包型'),
  field('服务方式'),
  field('条款快照'),
];
export const RESPONSIBILITY_CLAUSE_FIELDS: FieldDefinition[] = [
  ...['条款名称', '合同号', '合同类型', '服务责任类型', '数据齐备情况', '责任类型', '条款版本', '条款核实状态', '条款依据',
    '起算事件', '起算规则', '起算依据', '服务周期月数', '服务周期说明', '覆盖范围说明',
    '包含服务', '不包含事项', '服务方式', '服务包型', '费用边界', '服务要求',
    '周期服务要求', '变更说明及依据', '备注'].map((key: string) => field(key)),
  field('约定开始日期', 'date'), field('约定结束日期', 'date'),
];
export const CONTRACT_VIEWER =
  'https://m9odojouw5.feishuapp.com/app/app_17fsgyg2pwy/contract-detail';
export function contractNumbers(rows: BaseRow[]): string[] {
  return [
    ...new Set(
      rows.map((row) => text(row.fields['合同号']).trim()).filter(Boolean),
    ),
  ].sort();
}
export function contractUrls(numbers: string[]): string[] {
  const urls: string[] = [];
  for (let offset = 0; offset < numbers.length; offset += 100) {
    const url = new URL(CONTRACT_VIEWER);
    numbers
      .slice(offset, offset + 100)
      .forEach((number) => url.searchParams.append('contractNo', number));
    urls.push(url.toString());
  }
  return urls;
}
export function responsibilityMatches(
  row: BaseRow,
  projectId: string,
  contractIds: Set<string>,
  numbers: Set<string>,
): boolean {
  // New responsibilities belong to the contract. Project ownership is derived from the existing relation table.
  if (ids(row.fields['合同服务条款']).length
    || ['业务事件生成', '人工补录'].includes(text(row.fields['记录来源']))) {
    return numbers.has(text(row.fields['合同号']).trim());
  }
  const projects = ids(row.fields['历史来源项目']);
  if (projects.length) return projects.includes(projectId);
  const refs = ids(row.fields['历史项目合同关联']);
  if (refs.length) return refs.some((id) => contractIds.has(id));
  // 历史合同候选明确以顿号分隔；不使用模糊包含判断服务归属。
  return text(row.fields['合同号'])
    .split('、')
    .map((number) => number.trim())
    .some((number) => numbers.has(number));
}
