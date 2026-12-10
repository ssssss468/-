import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  BusinessRecord,
  ListQuery,
  ProjectResourceKey,
  ProjectResourceResult,
} from '@shared/api.interface';
import { BaseRepository } from './base.repository';
import { SubsystemCatalogService } from './subsystem-catalog.service';
import { ids, projectRow, text } from './base-value';
import {
  contractNumbers,
  contractUrls,
  responsibilityMatches,
  RESPONSIBILITY_FIELDS,
} from './project-resource-values';
@Injectable()
export class ProjectResourcesService {
  constructor(private readonly base: BaseRepository, private readonly subsystems: SubsystemCatalogService) {}
  async read(
    projectId: string,
    key: ProjectResourceKey,
    query: ListQuery,
  ): Promise<ProjectResourceResult> {
    if (!/^rec[a-zA-Z0-9]+$/.test(projectId))
      throw new BadRequestException('项目标识无效');
    const project = await this.base.get('projects', projectId);
    if (!project) throw new NotFoundException('项目不存在或无权访问');
    if (key === 'subsystems') {
      return this.subsystems.list({ ...query, projectId, demo: project.fields['演示数据'] === true });
    }
    const contracts = (
      await this.base.batchGet('contracts', ids(project.fields['项目合同关联']))
    ).filter((row) => ids(row.fields['关联项目']).includes(projectId));
    const allNumbers = contractNumbers(contracts);
    if (key === 'contracts') {
      const numbers = allNumbers.filter((number) => number.length <= 256);
      const warnings: string[] = [];
      const missing = contracts.filter(
        (row) => !text(row.fields['合同号']).trim(),
      ).length;
      if (missing)
        warnings.push(`${missing} 条项目合同关系尚未填写合同号，暂不能打开。`);
      if (numbers.length !== allNumbers.length)
        warnings.push('存在超过合同系统长度限制的合同号，需核对后打开。');
      return {
        items: [],
        total: contracts.length,
        hasMore: false,
        contractCount: numbers.length,
        contractUrls: contractUrls(numbers),
        warnings,
      };
    }
    const contractIds = new Set(contracts.map((row) => row.record_id));
    const scopedIds = new Set([
      ...ids(project.fields['历史服务责任']),
      ...contracts.flatMap((row) => ids(row.fields['服务责任台账'])),
    ]);
    if (scopedIds.size > 1000)
      throw new ConflictException(
        '该项目服务责任较多，请联系管理员按范围整理后查看',
      );
    const byId = new Map(
      (await this.base.batchGet('responsibilities', [...scopedIds])).map(
        (row) => [row.record_id, row],
      ),
    );
    // 按项目已有合同定向检索，不下载全量台账。
    for (let offset = 0; offset < allNumbers.length; offset += 20) {
      let cursor: string | undefined;
      let seen = 0;
      do {
        const result = await this.base.search(
          'responsibilities',
          [
            ...RESPONSIBILITY_FIELDS.map((field) => field.key),
            '历史来源项目',
            '历史项目合同关联',
          ],
          {
            conjunction: 'or',
            conditions: allNumbers.slice(offset, offset + 20).map((number) => ({
              field_name: '合同号',
              operator: 'contains',
              value: [number],
            })),
          },
          cursor,
          100,
        );
        for (const row of result.items ?? []) byId.set(row.record_id, row);
        seen += result.items?.length ?? 0;
        if (byId.size > 2000 || (result.has_more && seen >= 2000))
          throw new ConflictException(
            '该项目责任匹配结果较多，请联系管理员核对合同号后查看',
          );
        if (
          result.has_more &&
          (!result.page_token || result.page_token === cursor)
        )
          throw new ConflictException('服务责任分页异常，请刷新后重试');
        cursor = result.has_more ? result.page_token : undefined;
      } while (cursor);
    }
    const numbers = new Set(allNumbers);
    const rows = [...byId.values()].filter((row) =>
      responsibilityMatches(row, projectId, contractIds, numbers),
    );
    const result = this.page(
      rows.map((row) =>
        projectRow(row, {
          nameField: '服务责任名称',
          fields: RESPONSIBILITY_FIELDS,
        }),
      ),
      query,
    );
    const providerIds = [
      ...new Set(result.items.flatMap((row) => ids(row.values['执行服务商']))),
    ];
    const providers = new Map(
      (await this.base.batchGet('providers', providerIds)).map((row) => [
        row.record_id,
        text(row.fields['服务商名称']),
      ]),
    );
    const clauseIds: string[] = [...new Set(result.items.flatMap((row) => ids(row.values['合同服务条款'])))];
    const clauses = new Map((await this.base.batchGet('responsibilityClauses', clauseIds)).map((row) =>
      [row.record_id, text(row.fields['条款名称'])]));
    result.items.forEach((row) => {
      row.values['记录来源'] ||= '历史资料待核实';
      row.labels['合同服务条款'] = ids(row.values['合同服务条款']).map((id) => clauses.get(id) || '条款待核实');
      row.labels['执行服务商'] = ids(row.values['执行服务商']).map(
        (id) => providers.get(id) || '服务商待核实',
      );
    });
    result.warnings = rows.some(
      (row) => text(row.fields['责任状态']) === '状态待核实',
    )
      ? ['部分责任待核实，以核实后的合同条款为准。']
      : [];
    return result;
  }
  private page(
    items: BusinessRecord[],
    query: ListQuery,
  ): ProjectResourceResult {
    if (query.cursor && !/^\d{1,6}$/.test(query.cursor))
      throw new BadRequestException('分页位置无效');
    const filtered = query.status
      ? items.filter((row) => text(row.values['责任状态']) === query.status)
      : items;
    const offset = Number(query.cursor || 0);
    const size = query.pageSize ?? 20;
    const end = offset + size;
    return {
      items: filtered.slice(offset, end),
      total: filtered.length,
      hasMore: end < filtered.length,
      nextCursor: end < filtered.length ? String(end) : undefined,
      warnings: [],
    };
  }
}
