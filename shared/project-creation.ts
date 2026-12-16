/** Project lifecycle is derived from verified responsibilities, never manually selected. */
export const PROJECT_SERVICE_STATES = ['初始化', '服务中', '服务完结'] as const;
export type ProjectServiceState = (typeof PROJECT_SERVICE_STATES)[number];
export interface ProjectAddressResolution {
  address: string;
  province: string;
  city: string;
  district: string;
  town: string;
  gridId?: string;
  gridName?: string;
  issue?: string;
}
export interface ProjectServiceEvidence {
  status: string;
  verified: boolean;
  start: string;
  end: string;
}
export function projectServiceState(rows: ProjectServiceEvidence[], today: string): ProjectServiceState {
  const datesValid = (row: ProjectServiceEvidence): boolean => !row.start || !row.end || row.start <= row.end;
  const active = (row: ProjectServiceEvidence): boolean => row.verified && datesValid(row) && row.status === '服务中'
    && Boolean(row.start && row.start <= today) && (!row.end || row.end >= today);
  if (rows.some(active)) return '服务中';
  const ended = (row: ProjectServiceEvidence): boolean => row.verified && datesValid(row) && (
    ['已终止', '已完结', '已结束'].includes(row.status)
    || (Boolean(row.end && row.end < today) && ['服务中', '已到期'].includes(row.status))
  );
  return rows.length > 0 && rows.every(ended) ? '服务完结' : '初始化';
}

export interface ProjectGridCandidate {
  id: string;
  name: string;
  province: string;
  city: string;
  district: string;
  town: string;
}
const regionKey = (value: string): string => value.replace(/\s/g, '')
  .replace(/街道办事处$|街道$|办事处$|[省市区县镇乡]$/u, '');
/** Most specific configured ancestor wins. Equal ranks are ambiguous, never first-row wins. */
export function matchProjectGrid(
  address: Pick<ProjectAddressResolution, 'province' | 'city' | 'district' | 'town'>,
  grids: ProjectGridCandidate[],
): { grid?: ProjectGridCandidate; ambiguous: boolean } {
  const matches: { grid: ProjectGridCandidate; rank: number }[] = [];
  for (const grid of grids) {
    if (!grid.province || regionKey(grid.province) !== regionKey(address.province)) continue;
    if ((grid.town && !grid.district) || (grid.district && !grid.city
      && !['北京市', '天津市', '上海市', '重庆市'].includes(grid.province))) continue;
    let rank = 1;
    let matchesRegion = true;
    for (const [field, weight] of [['city', 2], ['district', 4], ['town', 8]] as const) {
      if (!grid[field]) continue;
      if (!address[field] || regionKey(grid[field]) !== regionKey(address[field])) matchesRegion = false;
      rank += weight;
    }
    if (matchesRegion) matches.push({ grid, rank });
  }
  const highest = Math.max(...matches.map((item) => item.rank));
  const best = matches.filter((item) => item.rank === highest);
  return { grid: best.length === 1 ? best[0].grid : undefined, ambiguous: best.length > 1 };
}
