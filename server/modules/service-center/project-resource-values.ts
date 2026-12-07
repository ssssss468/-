import type { FieldDefinition } from '../../../shared/api.interface';
import { ids, text, type BaseRow } from './base-value';
const field = (
  key: string,
  type: FieldDefinition['type'] = 'text',
): FieldDefinition => ({ key, label: key, type });
export const SUBSYSTEM_FIELDS: FieldDefinition[] = [
  field('业务系统名称'),
  field('业务系统parkcode'),
  field('软件类型'),
  field('解决方案标签', 'multiSelect'),
  field('来源parkcode'),
  field('实例核实状态'),
  field('授权有效期', 'date'),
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
