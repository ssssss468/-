import { SOFTWARE_SYSTEM_OPTIONS } from '@shared/subsystem-management';
import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  BusinessRecord,
  FieldValue,
  ListQuery,
  ProjectResourceResult,
} from '@shared/api.interface';
import { BaseRepository, type BaseFilter } from './base.repository';
import { dateTime, ids, numberField, projectRow, text, type BaseRow } from './base-value';
import { SUBSYSTEM_FIELDS } from './project-resource-values';
import { TtlCache } from '../../common/ttl-cache';

type Conditions = NonNullable<BaseFilter>['conditions'];

@Injectable()
export class SubsystemCatalogService {
  private readonly listCache = new TtlCache<ProjectResourceResult>(60_000);
  constructor(private readonly base: BaseRepository) {}
  private async projectMatches(keyword: string, limit: number): Promise<string[]> {
    const page = await this.base.search('projects', ['项目名称', '演示数据'], {
      conjunction: 'and',
      conditions: [
        { field_name: '演示数据', operator: 'is', value: ['false'] },
        { field_name: '项目名称', operator: 'contains', value: [keyword] },
      ],
    }, undefined, limit);
    return (page.items ?? [])
      .filter(row => row.record_id && row.fields['演示数据'] !== true)
      .map(row => row.record_id as string);
  }
  async warm(): Promise<void> {
    await this.list({ demo: false });
  }
  async list(query: ListQuery = {}): Promise<ProjectResourceResult> {
    return this.listCache.get(query, () => this.loadList(query));
  }
  private async loadList(query: ListQuery = {}): Promise<ProjectResourceResult> {
    if (query.projectId && !/^rec[a-zA-Z0-9]+$/.test(query.projectId))
      throw new BadRequestException('项目标识无效');
    const softwareSystem = query.softwareSystem?.trim();
    if (softwareSystem && !(SOFTWARE_SYSTEM_OPTIONS as readonly string[]).includes(softwareSystem))
      throw new BadRequestException('软件系统无效');
    const conditions: Conditions = [
      { field_name: '演示数据', operator: 'is', value: [query.demo ? 'true' : 'false'] },
      { field_name: '删除标记', operator: 'is', value: ['false'] },
    ];
    if (query.projectId)
      conditions.push({ field_name: '所属项目', operator: 'contains', value: [query.projectId] });
    if (query.status) {
      if (!['待核实', '已核实'].includes(query.status))
        throw new BadRequestException('实例核实状态无效');
      conditions.push({ field_name: '实例核实状态', operator: 'is', value: [query.status] });
    }
    if (softwareSystem)
      conditions.push({ field_name: '软件系统', operator: 'is', value: [softwareSystem] });
    const softwareType = query.softwareType?.trim();
    if (softwareType)
      conditions.push({ field_name: '软件类型', operator: 'is', value: [softwareType] });
    const filter: BaseFilter = { conjunction: 'and', conditions };
    const children: NonNullable<BaseFilter>['children'] = [];
    const projectKeyword = query.projectName?.trim();
    if (projectKeyword) {
      const matchedProjects = await this.projectMatches(projectKeyword, 50);
      if (!matchedProjects.length)
        return { items: [], total: 0, hasMore: false, nextCursor: undefined, warnings: [] };
      children.push({
        conjunction: 'or',
        conditions: matchedProjects.map((id: string) => ({
          field_name: '所属项目',
          operator: 'contains' as const,
          value: [id],
        })),
      });
    }
    const search = query.search?.trim();
    if (search) {
      const searchConditions: Conditions = [
        '子系统编号', '子系统名称', '业务系统名称', '服务地址', '软件类型',
        '业务系统parkcode', '来源parkcode',
      ].map((field_name: string) => ({
        field_name,
        operator: 'contains' as const,
        value: [search],
      }));
      searchConditions.push(...SOFTWARE_SYSTEM_OPTIONS.filter(name => name.includes(search))
        .map(name => ({ field_name: '软件系统', operator: 'is' as const, value: [name] })));
      const matchedProjects = await this.projectMatches(search, 20);
      searchConditions.push(...matchedProjects.map((id: string) => ({
        field_name: '所属项目',
        operator: 'contains' as const,
        value: [id],
      })));
      children.push({ conjunction: 'or', conditions: searchConditions });
    }
    if (children.length) filter.children = children;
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
      const item = projectRow(row, { nameField: '子系统名称', fields });
      const number = text(row.fields['子系统编号']).trim();
      const name = text(row.fields['子系统名称']).trim() ||
        text(row.fields['业务系统名称']).trim() || number;
      item.name = name;
      item.values['子系统名称'] = name;
      item.values['创建时间'] = dateTime(row.fields['创建时间']);
      item.values['创建人'] = text(row.fields['创建人']).trim();
      item.values['经度'] = numberField(row.fields['经度']) as FieldValue;
      item.values['纬度'] = numberField(row.fields['纬度']) as FieldValue;
      item.values['车位数'] = numberField(row.fields['车位数']) as FieldValue;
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
