import { SOFTWARE_SYSTEM_OPTIONS } from '@shared/subsystem-management';
import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  BusinessRecord,
  ListQuery,
  ProjectResourceResult,
} from '@shared/api.interface';
import { BaseRepository, type BaseFilter } from './base.repository';
import { ids, projectRow, text, type BaseRow } from './base-value';
import { SUBSYSTEM_FIELDS } from './project-resource-values';

@Injectable()
export class SubsystemCatalogService {
  constructor(private readonly base: BaseRepository) {}
  async list(query: ListQuery = {}): Promise<ProjectResourceResult> {
    if (query.projectId && !/^rec[a-zA-Z0-9]+$/.test(query.projectId))
      throw new BadRequestException('项目标识无效');
    const conditions: NonNullable<BaseFilter>['conditions'] = [
      {
        field_name: '演示数据',
        operator: 'is',
        value: [query.demo ? 'true' : 'false'],
      },
    ];
    if (query.projectId)
      conditions.push({
        field_name: '所属项目',
        operator: 'contains',
        value: [query.projectId],
      });
    if (query.status) {
      if (!['待核实', '已核实'].includes(query.status))
        throw new BadRequestException('实例核实状态无效');
      conditions.push({
        field_name: '实例核实状态',
        operator: 'is',
        value: [query.status],
      });
    }
    const filter: BaseFilter = { conjunction: 'and', conditions };
    const search = query.search?.trim();
    if (search)
      filter.children = [
        {
          conjunction: 'or',
          conditions: [...[
            '子系统编号',
            '业务系统名称',
            '软件类型',
            '业务系统parkcode',
            '来源parkcode',
          ].map((field_name: string) => ({
            field_name,
            operator: 'contains' as const,
            value: [search],
          })), ...SOFTWARE_SYSTEM_OPTIONS.filter(name => name.includes(search))
            .map(name => ({field_name: '软件系统', operator: 'is' as const, value: [name]}))],
        },
      ];
    const fields = [
      ...SUBSYSTEM_FIELDS,
      {
        key: '所属项目',
        label: '所属项目',
        type: 'link' as const,
        target: 'projects' as const,
        multiple: true,
      },
    ];
    const page = await this.base.search(
      'subsystems',
      fields.map((f) => f.key),
      filter,
      query.cursor,
      query.pageSize ?? 20,
    );
    const rows: BaseRow[] = (page.items ?? []).filter(
      (row: BaseRow) =>
        !query.projectId ||
        ids(row.fields['所属项目']).includes(query.projectId),
    );
    const projects = await this.base.batchGet(
      'projects',
      rows.flatMap((row: BaseRow) => ids(row.fields['所属项目'])),
    );
    const names = new Map(
      projects.map((row: BaseRow) => [
        row.record_id,
        text(row.fields['项目名称']),
      ]),
    );
    const items: BusinessRecord[] = rows.map((row: BaseRow) => {
      const item = projectRow(row, { nameField: '业务系统名称', fields });
      item.labels['所属项目'] = ids(row.fields['所属项目']).map(
        (id: string) => names.get(id) || '项目名称待补充',
      );
      // 子系统归属项目；项目与合同的关系由独立关系表维护。
      return item;
    });
    return {
      items,
      total: page.total,
      hasMore: Boolean(page.has_more),
      nextCursor: page.has_more ? page.page_token : undefined,
      warnings: [],
    };
  }
}
