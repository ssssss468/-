import { ConflictException, Injectable } from '@nestjs/common';
import { projectGridSourceId, type BusinessRecord, type ProjectAreaCounts } from '@shared/api.interface';
import { BaseRepository, type BaseFilter } from './base.repository';
import { PgDirectoryService } from './pg-directory.service';
import { ReadCache } from './read-cache';
import { ids, text, type BaseRow } from './base-value';

export function countProjectAreas(projects: BaseRow[], grids: BusinessRecord[]): ProjectAreaCounts {
  const nodesBySource = new Map<string, Set<string>>();
  const byNode: Record<string, number> = {};
  for (const grid of grids) {
    const path = ['省', '市', '区／县', '所属镇街'].map(field => String(grid.values[field] ?? '').trim()).filter(Boolean);
    if (!grid.values['省']) path.unshift('行政区域待补充');
    const nodeIds = path.map((_part, i) => 'area:' + JSON.stringify(path.slice(0, i + 1)));
    nodeIds.push('grid:' + grid.id);
    for (const node of nodeIds) byNode[node] ??= 0;
    const sourceId = projectGridSourceId(grid);
    if (!sourceId) continue;
    const existing = nodesBySource.get(sourceId) ?? new Set<string>();
    for (const node of nodeIds) existing.add(node);
    nodesBySource.set(sourceId, existing);
  }
  let outsideGridTree = 0;
  for (const project of projects) {
    const nodes = new Set(ids(project.fields['所属服务网格']).flatMap(id => [...(nodesBySource.get(id) ?? [])]));
    if (!nodes.size) outsideGridTree++;
    for (const node of nodes) byNode[node]++;
  }
  return { total: projects.length, outsideGridTree, byNode };
}

@Injectable()
export class ProjectDirectoryIndexService {
  private readonly reads: ReadCache;
  constructor(private readonly base: BaseRepository, private readonly directory: PgDirectoryService) {
    this.reads = base.reads ?? new ReadCache();
  }

  private async scan(key: 'projects' | 'contracts', fields: string[], filter: BaseFilter): Promise<BaseRow[]> {
    const rows: BaseRow[] = [];
    const seen = new Set<string>();
    let cursor: string | undefined;
    do {
      const page = await this.base.search(key, fields, filter, cursor, 500);
      rows.push(...(page.items ?? []));
      if (!page.has_more) break;
      if (!page.page_token || seen.has(page.page_token) || rows.length >= 100_000)
        throw new ConflictException('项目索引读取不完整，请稍后重试');
      seen.add(page.page_token);
      cursor = page.page_token;
    } while (cursor);
    if (new Set(rows.map(row => row.record_id)).size !== rows.length)
      throw new ConflictException('项目索引分页重复，请稍后重试');
    return rows;
  }

  areaCounts(demo = false): Promise<ProjectAreaCounts> {
    return this.reads.read(['project-area-counts-v1', demo], 60, async () => {
      const [projects, grids] = await Promise.all([
        this.scan('projects', ['所属服务网格', '演示数据'], { conjunction: 'and', conditions: [
          { field_name: '演示数据', operator: 'is', value: [demo ? 'true' : 'false'] },
        ] }),
        this.directory.listGrids({ all: true }),
      ]);
      return countProjectAreas(projects, grids.items);
    });
  }

  contractRelations(term: string, demo = false): Promise<string[]> {
    const number = term.trim().normalize('NFKC').toUpperCase();
    return this.reads.read(['project-contract-number-v1', number, demo], 60, async () => {
      const rows = await this.scan('contracts', ['合同号', '演示数据'], { conjunction: 'and', conditions: [
        { field_name: '合同号', operator: 'is', value: [number] },
        { field_name: '演示数据', operator: 'is', value: [demo ? 'true' : 'false'] },
      ] });
      return rows.filter(row => text(row.fields['合同号']).trim().normalize('NFKC').toUpperCase() === number)
        .map(row => row.record_id);
    });
  }
}
