import type { BusinessRecord } from './api.interface';

export interface ProjectAreaCounts {
  total: number;
  outsideGridTree: number;
  byNode: Record<string, number>;
}

/** PG grid directories preserve the original Base link in their business number. */
export function projectGridSourceId(grid: BusinessRecord): string | undefined {
  if (/^rec[a-zA-Z0-9]+$/.test(grid.id)) return grid.id;
  const match = /^BASE-(rec[a-zA-Z0-9]+)$/.exec(String(grid.values['网格编号'] ?? ''));
  return match?.[1];
}
