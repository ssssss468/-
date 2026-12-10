import { Injectable } from '@nestjs/common';
import type {
  BusinessRecord,
  ListResult,
  ResponsibilityLedgerQuery,
  ResponsibilityClauseQuery,
} from '@shared/api.interface';
import { BaseRepository, type BaseFilter } from './base.repository';
import { date, ids, projectRow, text } from './base-value';
import { RESPONSIBILITY_FIELDS, RESPONSIBILITY_CLAUSE_FIELDS } from './project-resource-values';

export function ledgerFilter(
  query: ResponsibilityLedgerQuery,
  now = Date.now(),
): BaseFilter {
  const conditions: NonNullable<BaseFilter['conditions']> = [];
  if (query.clauseId)
    conditions.push({ field_name: '合同服务条款', operator: 'contains', value: [query.clauseId] });
  if (query.recordSource && query.recordSource !== '历史资料待核实') {
    conditions.push({ field_name: '记录来源', operator: 'is', value: [query.recordSource] });
  }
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
  if (query.recordSource === '历史资料待核实') filter.children = [{
    conjunction: 'or', conditions: [
      { field_name: '记录来源', operator: 'is', value: ['历史资料待核实'] },
      { field_name: '记录来源', operator: 'isEmpty', value: [] },
    ],
  }];
  if (query.search?.trim())
    filter.children = [...(filter.children ?? []),
      {
        conjunction: 'or',
        conditions: ['服务责任名称', '合同号'].map((field: string) => ({
          field_name: field,
          operator: 'contains',
          value: [query.search.trim()],
        })),
      },
    ];
  return !conditions.length && filter.children?.length === 1
    ? filter.children[0]
    : filter;
}

@Injectable()
export class ResponsibilityLedgerService {
  constructor(private readonly base: BaseRepository) {}

  async clauses(query: ResponsibilityClauseQuery): Promise<ListResult> {
    const conditions: NonNullable<BaseFilter['conditions']> = [];
    for (const [key, value] of [['责任类型', query.type], ['条款核实状态', query.status], ['合同号', query.contractNo]]) {
      if (value) conditions.push({ field_name: key, operator: 'is', value: [value] });
    }
    const filter: BaseFilter = { conjunction: 'and', conditions };
    if (query.search?.trim()) filter.children = [{ conjunction: 'or', conditions:
      ['条款名称', '合同号'].map((key: string) => ({ field_name: key, operator: 'contains', value: [query.search.trim()] })),
    }];
    const source = await this.base.search('responsibilityClauses',
      RESPONSIBILITY_CLAUSE_FIELDS.map((f) => f.key), filter, query.cursor, query.pageSize ?? 20);
    return { items: (source.items ?? []).map((row) => projectRow(row, {
      nameField: '条款名称', fields: RESPONSIBILITY_CLAUSE_FIELDS,
    })), hasMore: Boolean(source.has_more), total: source.total,
    nextCursor: source.has_more ? source.page_token : undefined };
  }

  async list(query: ResponsibilityLedgerQuery): Promise<ListResult> {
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
    const clauseIds: string[] = [...new Set(items.flatMap((row) => ids(row.values['合同服务条款'])))];
    const clauses = new Map((await this.base.batchGet('responsibilityClauses', clauseIds))
      .map((row) => [row.record_id, text(row.fields['条款名称'])]));
    for (const row of items) {
      row.values['记录来源'] ||= '历史资料待核实';
      row.labels['合同服务条款'] = ids(row.values['合同服务条款']).map((id) => clauses.get(id) || '条款待核实');
      row.labels['执行服务商'] = ids(row.values['执行服务商']).map(
        (id) => providers.get(id) || '服务商待核实',
      );
    }
    return {
      items,
      total: source.total,
      hasMore: Boolean(source.has_more),
      nextCursor: source.has_more ? source.page_token : undefined,
    };
  }
}
