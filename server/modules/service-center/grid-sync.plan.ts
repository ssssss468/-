import { text, ids, type BaseRow } from './base-value';

export const CRM_BASE = 'Ltr8bojQVasP7lscpSdchdwZndg';
export const CRM_GRID_TABLE = 'tbl2pWrsHPrg3lGk';
export const CRM_GRID_FIELDS = [
  '所在网格',
  '网格唯一性ID（必填）',
  '省',
  '市',
  '区',
  '所属镇街',
  '客服网格员（人员）',
  '最后修改时间',
];
export const GRID_SYNC_FIELDS = [
  '网格名称',
  'CRM来源记录ID',
  'CRM网格ID',
  '省',
  '市',
  '区／县',
  '所属镇街',
  '地域范围',
  '网格负责人',
  'CRM最后修改时间',
  '最近同步时间',
  'CRM来源链接',
  'CRM同步状态',
  '状态',
  '演示数据',
];
export const STAFF_SYNC_FIELDS = ['姓名', 'CRM人员标识', '状态', '所属服务商', '演示数据'];
export interface SyncChange {
  key: string;
  recordId?: string;
  fields: Record<string, unknown>;
}
interface GridPerson {
  id: string;
  name: string;
}
export function people(row: BaseRow): GridPerson[] {
  const raw: unknown = row.fields['客服网格员（人员）'];
  if (!Array.isArray(raw)) return [];
  return raw.map((value: unknown): GridPerson => {
    if (
      !value ||
      typeof value !== 'object' ||
      !('id' in value) ||
      !('name' in value) ||
      typeof value.id !== 'string' ||
      !/^on_[a-zA-Z0-9]+$/.test(value.id) ||
      typeof value.name !== 'string' ||
      !value.name.trim()
    )
      throw new Error('CRM网格人员缺少稳定身份或姓名，停止同步');
    return { id: value.id, name: value.name.trim() };
  });
}
export function validateSource(rows: BaseRow[]): void {
  if (!rows.length || rows.length > 2000)
    throw new Error('CRM网格数量异常，停止同步');
  const records = new Set<string>();
  const keys = new Set<string>();
  const names = new Map<string, string>();
  for (const row of rows) {
    const key: string = text(row.fields['网格唯一性ID（必填）']);
    if (
      !/^rec[a-zA-Z0-9]+$/.test(row.record_id ?? '') ||
      records.has(row.record_id) ||
      !key ||
      keys.has(key) ||
      !text(row.fields['所在网格'])
    )
      throw new Error('CRM网格ID重复或缺少必要字段，停止同步');
    records.add(row.record_id);
    keys.add(key);
    for (const person of people(row)) {
      if (names.has(person.id) && names.get(person.id) !== person.name)
        throw new Error('同一CRM人员身份对应多个姓名，停止同步');
      names.set(person.id, person.name);
    }
  }
}
function indexed(rows: BaseRow[], field: string): Map<string, BaseRow> {
  const result = new Map<string, BaseRow>();
  for (const row of rows) {
    const key: string = text(row.fields[field]);
    if (!key) continue;
    if (row.fields['演示数据'] === true || !row.record_id || result.has(key))
      throw new Error('本地同步键冲突，停止同步');
    result.set(key, row);
  }
  return result;
}
function equal(a: unknown, b: unknown): boolean {
  if (
    (a === null || a === undefined || a === '') &&
    (b === null || b === undefined || b === '')
  )
    return true;
  if (Array.isArray(b))
    return (
      JSON.stringify([...ids(a)].sort()) === JSON.stringify([...ids(b)].sort())
    );
  if (typeof b === 'string') return text(a) === b;
  return a === b;
}
function change(
  key: string,
  fields: Record<string, unknown>,
  current?: BaseRow,
): SyncChange | undefined {
  if (
    current &&
    Object.entries(fields).every(([name, value]: [string, unknown]) =>
      equal(current.fields[name], value),
    )
  )
    return;
  return { key, recordId: current?.record_id, fields };
}
export function planStaff(source: BaseRow[], current: BaseRow[]): SyncChange[] {
  validateSource(source);
  const byId: Map<string, BaseRow> = indexed(current, 'CRM人员标识');
  const unique = new Map<string, GridPerson>();
  source
    .flatMap(people)
    .forEach((person: GridPerson) => unique.set(person.id, person));
  return [...unique.values()].flatMap((person: GridPerson) => {
    const result: SyncChange | undefined = change(
      person.id,
      { 姓名: person.name, CRM人员标识: person.id, 演示数据: false },
      byId.get(person.id),
    );
    return result ? [result] : [];
  });
}
export function planGrids(
  source: BaseRow[],
  current: BaseRow[],
  staff: BaseRow[],
  now: number,
): SyncChange[] {
  validateSource(source);
  const byId: Map<string, BaseRow> = indexed(current, 'CRM来源记录ID');
  const staffById: Map<string, BaseRow> = indexed(staff, 'CRM人员标识');
  const seen = new Set<string>();
  const changes: SyncChange[] = [];
  for (const row of source) {
    seen.add(row.record_id);
    const region: string[] = ['省', '市', '区', '所属镇街']
      .map((field: string) => text(row.fields[field]))
      .filter(Boolean);
    const owners: string[] = people(row).map((person: GridPerson) => {
      const target: BaseRow | undefined = staffById.get(person.id);
      if (!target?.record_id)
        throw new Error('CRM网格员身份尚未关联，停止同步');
      return target.record_id;
    });
    const result: SyncChange | undefined = change(
      row.record_id,
      {
        网格名称: text(row.fields['所在网格']),
        CRM来源记录ID: row.record_id,
        CRM网格ID: text(row.fields['网格唯一性ID（必填）']),
        省: text(row.fields['省']),
        市: text(row.fields['市']),
        '区／县': text(row.fields['区']),
        所属镇街: text(row.fields['所属镇街']),
        地域范围: [...new Set(region)].join('；'),
        网格负责人: owners,
        CRM最后修改时间: Number(row.fields['最后修改时间']) || null,
        最近同步时间: now,
        CRM来源链接: `https://akeparking.feishu.cn/base/${CRM_BASE}?table=${CRM_GRID_TABLE}&record=${row.record_id}`,
        CRM同步状态: '已同步',
        状态: '有效',
        演示数据: false,
      },
      byId.get(row.record_id),
    );
    if (result) changes.push(result);
  }
  // 只处理完整源快照中确实消失的索引，保留记录及项目反向关联，不删除。
  for (const [key, row] of byId) {
    if (!seen.has(key)) {
      const result: SyncChange | undefined = change(
        key,
        { 状态: '停用', CRM同步状态: '来源已移除', 最近同步时间: now },
        row,
      );
      if (result) changes.push(result);
    }
  }
  const removed: number = [...byId.keys()].filter(
    (key: string) => !seen.has(key),
  ).length;
  if (byId.size > 10 && removed > byId.size * 0.2)
    throw new Error('CRM网格数量大幅减少，停止同步并等待核对');
  return changes;
}
