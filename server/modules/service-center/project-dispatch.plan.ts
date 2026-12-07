import { ids, text, type BaseRow } from './base-value';
import type { SyncChange } from './grid-sync.plan';

export const PROJECT_DISPATCH_FIELDS = [
  '项目名称',
  '项目指定接单负责人',
  '默认接单负责人',
  '接单责任归属',
  '接单负责人来源',
  '所属服务网格',
  '演示数据',
];
export interface DispatchResolution {
  personIds: string[];
  source: '项目指定' | '跟随网格' | '待配置';
  reason: string;
}
export function resolveDispatch(
  project: BaseRow,
  grids: Map<string, BaseRow>,
  staff: Map<string, BaseRow>,
): DispatchResolution {
  const designated: string[] = ids(project.fields['项目指定接单负责人']);
  const pending = (reason: string): DispatchResolution => ({
    personIds: [],
    source: '待配置',
    reason,
  });
  const available = (id: string): boolean =>
    staff.has(id) && text(staff.get(id)?.fields['状态']) !== '停用';
  if (designated.length) {
    if (designated.length !== 1 || !available(designated[0]))
      return pending('项目指定人员不唯一、已停用或无法访问');
    return { personIds: designated, source: '项目指定', reason: '' };
  }
  if (text(project.fields['接单责任归属']) !== '我方网格负责')
    return pending(
      text(project.fields['接单责任归属']) === '服务商负责'
        ? '请指定服务商项目负责人'
        : '接单责任归属待核实',
    );
  const gridIds: string[] = ids(project.fields['所属服务网格']);
  if (gridIds.length !== 1) return pending('尚未关联唯一服务网格');
  const grid: BaseRow | undefined = grids.get(gridIds[0]);
  if (!grid || text(grid.fields['状态']) !== '有效')
    return pending('所属网格已停用或无法访问');
  const owners: string[] = [...new Set(ids(grid.fields['网格负责人']))];
  if (owners.length !== 1 || !available(owners[0]))
    return pending('网格员未配置、不唯一或已停用');
  return { personIds: owners, source: '跟随网格', reason: '' };
}
export function planProjectDispatch(
  projects: BaseRow[],
  grids: BaseRow[],
  staff: BaseRow[],
): SyncChange[] {
  const gridById = new Map<string, BaseRow>(
    grids.map((row: BaseRow) => [row.record_id, row]),
  );
  const staffById = new Map<string, BaseRow>(
    staff.map((row: BaseRow) => [row.record_id, row]),
  );
  return projects.flatMap((project: BaseRow): SyncChange[] => {
    if (project.fields['演示数据'] === true) return [];
    if (!project.record_id)
      throw new Error('项目缺少稳定标识，停止更新接单负责人');
    const result: DispatchResolution = resolveDispatch(
      project,
      gridById,
      staffById,
    );
    if (
      JSON.stringify(ids(project.fields['默认接单负责人']).sort()) ===
        JSON.stringify([...result.personIds].sort()) &&
      text(project.fields['接单负责人来源']) === result.source
    )
      return [];
    return [
      {
        key: project.record_id,
        recordId: project.record_id,
        fields: {
          默认接单负责人: result.personIds,
          接单负责人来源: result.source,
        },
      },
    ];
  });
}
