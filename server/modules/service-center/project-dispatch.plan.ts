import { ids, text, type BaseRow } from './base-value';
import type { BaseRepository } from './base.repository';
import type { SyncChange } from './grid-sync.plan';
import type { DispatchSource } from '@shared/api.interface';

export const PROJECT_DISPATCH_FIELDS = [
  '项目名称',
  '项目指定接单负责人',
  '默认接单负责人',
  '接单责任归属',
  '接单负责人来源',
  '所属服务网格',
  '售后负责经销商',
  '演示数据',
];
export const PROVIDER_DISPATCH_FIELDS = [
  '服务商名称', '默认接单负责人', '准入状态', '演示数据',
];
export interface DispatchResolution {
  personIds: string[];
  defaultPersonIds: string[];
  source: DispatchSource;
  reason?: string;
}
export function resolveDispatch(
  project: BaseRow,
  grids: Map<string, BaseRow>,
  staff: Map<string, BaseRow>,
  providers: Map<string, BaseRow> = new Map(),
): DispatchResolution {
  const designated: string[] = ids(project.fields['项目指定接单负责人']);
  const demo = project.fields['演示数据'] === true;
  const sameEnvironment = (row: BaseRow | undefined) => (row?.fields['演示数据'] === true) === demo;
  const available = (id: string): boolean => {
    const person = staff.get(id);
    return text(person?.fields['状态']) === '在岗' && sameEnvironment(person);
  };
  const responsibility: string = text(project.fields['接单责任归属']);
  const dealer: boolean = responsibility === '服务商负责';
  const pending = (reason: string): DispatchResolution => ({
    personIds: [], defaultPersonIds: [], source: '待配置', reason,
  });
  if (!dealer && responsibility !== '我方网格负责')
    return pending('售后责任归属待核实');
  let owners: string[] = [];
  let providerId: string | undefined;
  if (dealer) {
    const providerIds: string[] = ids(project.fields['售后负责经销商']);
    if (providerIds.length !== 1) return pending('请明确唯一的售后负责经销商');
    providerId = providerIds[0];
    const provider: BaseRow | undefined = providers.get(providerId);
    if (!provider || !sameEnvironment(provider) || text(provider.fields['准入状态']) === '暂停合作')
      return pending('负责经销商不存在或已暂停合作');
    owners = [...new Set(ids(provider.fields['默认接单负责人']))];
  } else {
    const gridIds: string[] = ids(project.fields['所属服务网格']);
    const grid: BaseRow | undefined = gridIds.length === 1 ? grids.get(gridIds[0]) : undefined;
    owners = text(grid?.fields['状态']) === '有效' && sameEnvironment(grid)
      ? [...new Set(ids(grid?.fields['网格负责人']))] : [];
  }
  const eligible = (id: string): boolean => available(id) && (!dealer ||
    (ids(staff.get(id)?.fields['所属服务商']).length === 1 &&
      ids(staff.get(id)?.fields['所属服务商'])[0] === providerId));
  const defaultPersonIds: string[] = owners.length === 1 && eligible(owners[0]) ? owners : [];
  if (designated.length) {
    const valid: boolean = designated.length === 1 && eligible(designated[0]);
    return valid ? { personIds: designated, defaultPersonIds, source: '项目指定' }
      : { personIds: [], defaultPersonIds, source: '待配置',
        reason: dealer ? '指定人员不在岗或不属于负责经销商' : '指定人员无效或不在岗' };
  }
  if (!defaultPersonIds.length) return pending(dealer
    ? '经销商默认接单人未配置、不在岗或所属单位不符' : '网格或网格负责人待配置');
  return { personIds: defaultPersonIds, defaultPersonIds, source: dealer ? '跟随经销商' : '跟随网格' };
}

export async function loadProjectDispatch(
  base: BaseRepository,
  projects: BaseRow[],
  extraProviderIds: string[] = [],
) {
  const [grids, providers, designatedStaff] = await Promise.all([
    base.batchGet('grids', projects.flatMap(project => ids(project.fields['所属服务网格']))),
    base.batchGet('providers', [
      ...new Set([
        ...projects.flatMap(project => ids(project.fields['售后负责经销商'])),
        ...extraProviderIds,
      ]),
    ]),
    base.batchGet('staff', projects.flatMap(project => ids(project.fields['项目指定接单负责人']))),
  ]);
  const dependentStaffIds = [
    ...grids.flatMap(grid => ids(grid.fields['网格负责人'])),
    ...providers.flatMap(provider => ids(provider.fields['默认接单负责人'])),
  ];
  const dependentStaff: BaseRow[] = dependentStaffIds.length
    ? await base.batchGet('staff', [...new Set(dependentStaffIds)])
    : [];
  const gridById = new Map(grids.map(row => [row.record_id, row]));
  const staffById = new Map(
    [...designatedStaff, ...dependentStaff].map(row => [row.record_id, row]),
  );
  const providerById = new Map(providers.map(row => [row.record_id, row]));
  return {
    grids: gridById, staff: staffById, providers: providerById,
    results: new Map(projects.map(project => [project.record_id, resolveDispatch(project, gridById, staffById, providerById)])),
  };
}
export function planProjectDispatch(
  projects: BaseRow[],
  grids: BaseRow[],
  staff: BaseRow[],
  providers: BaseRow[] = [],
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
      new Map(providers.map((row: BaseRow) => [row.record_id, row])),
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
