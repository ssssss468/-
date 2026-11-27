import { Injectable } from '@nestjs/common';
import type {
  BusinessRecord,
  ListResult,
  ResponsibilityQuery,
} from '../../../shared/api.interface';
import { BaseRepository, type BaseFilter } from './base.repository';
import { date, ids, projectRow, text } from './base-value';
import { RESPONSIBILITY_FIELDS } from './project-resource-values';

export function ledgerFilter(
  query: ResponsibilityQuery,
  now = Date.now(),
): BaseFilter {
  const conditions: NonNullable<BaseFilter['conditions']> = [];
  for (const [field, value] of [
    ['责任类型', query.type],
    ['责任状态', query.status],
    ['资料核实状态', query.verification],
  ]) {
    if (value)
      conditions.push({ field_name: field, operator: 'is', value: [value] });
  }
  const midnight: number = Date.parse(date(now) + 'T00:00:00+08:00');
  if (query.expiry === 'undated') {
    conditions.push({
      field_name: '服务结束日期',
      operator: 'isEmpty',
      value: [],
    });
  } else if (query.expiry === 'expired') {
    conditions.push({
      field_name: '服务结束日期',
      operator: 'isLess',
      value: ['ExactDate', String(midnight)],
    });
  } else if (query.expiry === 'next30') {
    conditions.push({
      field_name: '服务结束日期',
      operator: 'isGreater',
      value: ['ExactDate', String(midnight - 1)],
    });
    conditions.push({
      field_name: '服务结束日期',
      operator: 'isLess',
      value: ['ExactDate', String(midnight + 31 * 86400000)],
    });
  }
  const filter: BaseFilter = { conjunction: 'and', conditions };
  if (query.search?.trim())
    filter.children = [
      {
        conjunction: 'or',
        conditions: ['服务责任名称', '合同号'].map((field: string) => ({
          field_name: field,
          operator: 'contains',
          value: [query.search.trim()],
        })),
      },
    ];
  return !conditions.length && filter.children?.length
    ? filter.children[0]
    : filter;
}

@Injectable()
export class ResponsibilityLedgerService {
  constructor(private readonly base: BaseRepository) {}

  async list(query: ResponsibilityQuery): Promise<ListResult> {
    const source = await this.base.search(
      'responsibilities',
      [...RESPONSIBILITY_FIELDS.map((field) => field.key)],
      ledgerFilter(query),
      query.cursor,
      query.pageSize ?? 20,
    );
    const items: BusinessRecord[] = (source.items ?? []).map((row) =>
      projectRow(row, {
        nameField: '服务责任名称',
        fields: RESPONSIBILITY_FIELDS,
      }),
    );
    const providerIds: string[] = [
      ...new Set(items.flatMap((row) => ids(row.values['执行服务商']))),
    ];
    const providers = new Map(
      (await this.base.batchGet('providers', providerIds)).map((row) => [
        row.record_id,
        text(row.fields['服务商名称']),
      ]),
    );
    for (const row of items)
      row.labels['执行服务商'] = ids(row.values['执行服务商']).map(
        (id) => providers.get(id) || '服务商待核实',
      );
    return {
      items,
      total: source.total,
      hasMore: Boolean(source.has_more),
      nextCursor: source.has_more ? source.page_token : undefined,
    };
  }
}
