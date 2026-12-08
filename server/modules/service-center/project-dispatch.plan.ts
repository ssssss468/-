import { ids, text, type BaseRow } from './base-value';
import type { BaseRepository } from './base.repository';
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
  defaultPersonIds: string[];
  source: '项目指定' | '跟随网格' | '待配置';
}
export function resolveDispatch(
  project: BaseRow,
  grids: Map<string, BaseRow>,
  staff: Map<string, BaseRow>,
): DispatchResolution {
  const designated: string[] = ids(project.fields['项目指定接单负责人']);
  const demo = project.fields['演示数据'] === true;
  const sameEnvironment = (row: BaseRow | undefined) => (row?.fields['演示数据'] === true) === demo;
  const available = (id: string): boolean => {
    const person = staff.get(id);
    return text(person?.fields['状态']) === '在岗' && sameEnvironment(person);
  };
  const gridIds = ids(project.fields['所属服务网格']);
  const grid = gridIds.length === 1 ? grids.get(gridIds[0]) : undefined;
  const owners = text(grid?.fields['状态']) === '有效' && sameEnvironment(grid)
    ? [...new Set(ids(grid?.fields['网格负责人']))] : [];
  const defaultPersonIds = owners.length === 1 && available(owners[0]) ? owners : [];
  if (designated.length) {
    const valid = designated.length === 1 && available(designated[0]);
    return { personIds: valid ? designated : [], defaultPersonIds, source: valid ? '项目指定' : '待配置' };
  }
  return { personIds: defaultPersonIds, defaultPersonIds, source: defaultPersonIds.length ? '跟随网格' : '待配置' };
}

export async function loadProjectDispatch(base: BaseRepository, projects: BaseRow[]) {
  const grids = await base.batchGet('grids', projects.flatMap(project => ids(project.fields['所属服务网格'])));
  const staff = await base.batchGet('staff', [
    ...projects.flatMap(project => ids(project.fields['项目指定接单负责人'])),
    ...grids.flatMap(grid => ids(grid.fields['网格负责人'])),
  ]);
  const gridById = new Map(grids.map(row => [row.record_id, row]));
  const staffById = new Map(staff.map(row => [row.record_id, row]));
  return {
    grids: gridById, staff: staffById,
    results: new Map(projects.map(project => [project.record_id, resolveDispatch(project, gridById, staffById)])),
  };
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
        JSON.stringify([...result.defaultPersonIds].sort()) &&
      text(project.fields['接单负责人来源']) === result.source
    )
      return [];
    return [
      {
        key: project.record_id,
        recordId: project.record_id,
        fields: {
          默认接单负责人: result.defaultPersonIds,
          接单负责人来源: result.source,
        },
      },
    ];
  });
}
