import { Inject, Optional } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { ResponsibilitySnapshot, type SnapshotStatus } from './responsibility-snapshot';
import { setInterval, clearInterval } from 'node:timers';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, type OnModuleInit, type OnModuleDestroy } from '@nestjs/common';
import type {
  BusinessRecord, ContractResponsibilityBatchQuery, ContractResponsibilityBatchResult,
  ContractResponsibilityGroup, ContractResponsibilityQuery, ContractResponsibilityResult,
} from '@shared/api.interface';
import { BaseRepository, type BaseTableKey, type RowsResult } from './base.repository';
import { date, ids, projectRow, text, type BaseRow } from './base-value';
import { projectServiceState, type ProjectServiceState } from '@shared/api.interface';
import {
  contractNumbers, responsibilityMatches, RESPONSIBILITY_CLAUSE_FIELDS, RESPONSIBILITY_FIELDS,
} from './project-resource-values';

const CLAUSE_INDEX_FIELDS: string[] = [
  '条款名称', '合同号', '合同类型', '服务责任类型', '条款核实状态', '数据齐备情况',
  '起算规则', '服务周期说明', '服务方式', '服务包型', '服务要求',
];
const BATCH_INDEX_FIELDS: string[] = [
  '服务责任名称', '合同号', '合同服务条款', '责任类型', '责任状态', '资料核实状态',
  '记录来源', '批次号', '服务开始日期', '服务结束日期', '历史来源项目', '历史项目合同关联',
];
interface ResponsibilityIndex {
  clauses: BaseRow[];
  batches: BaseRow[];
  clauseContracts: Map<string, string>;
  snapshotStatus?: SnapshotStatus;
  snapshotUpdatedAt?: string;
}
interface ResponsibilityScope {
  index: ResponsibilityIndex;
  clauses: BaseRow[];
  batches: BaseRow[];
  contracts: Set<string>;
}

/** Multiple historical candidates are not a confirmed contract relationship. */
export function batchContract(row: BaseRow, clauseContracts: Map<string, string>): string {
  const stated: string = text(row.fields['合同号']).trim();
  const linked: string[] = [...new Set(ids(row.fields['合同服务条款'])
    .map((id: string) => clauseContracts.get(id) || '').filter(Boolean))];
  if (stated.includes('、') || linked.length > 1) return '';
  if (stated && linked.length && stated !== linked[0]) return '';
  if (['待核实', '待确认', '未明确', '未关联合同', '无'].includes(stated)) return '';
  return stated || linked[0] || '';
}

export function matchesBatch(
  row: BaseRow, query: ContractResponsibilityQuery, now: number = Date.now(),
): boolean {
  if (query.recordSource && (text(row.fields['记录来源']) || '历史资料待核实') !== query.recordSource)
    return false;
  if (query.status && (text(row.fields['责任状态']) || '状态待核实') !== query.status) return false;
  for (const [field, value] of [
    ['责任类型', query.type], ['资料核实状态', query.verification],
  ]) if (value && text(row.fields[field]) !== value) return false;
  if (!query.expiry) return true;
  const end: string = date(row.fields['服务结束日期']);
  const today: string = date(now);
  if (query.expiry === 'undated') return !end;
  if (query.expiry === 'expired') return Boolean(end && end < today);
  if (query.expiry === 'next30') {
    const last: string = date(Date.parse(today + 'T00:00:00+08:00') + 30 * 86400000);
    return Boolean(end && end >= today && end <= last);
  }
  return true;
}

@Injectable()
export class ContractResponsibilitiesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ContractResponsibilitiesService.name);
  private readonly snapshot?: ResponsibilitySnapshot;
  private timer?: NodeJS.Timeout;
  private indexedRows?: { rows: [BaseRow[], BaseRow[]]; index: ResponsibilityIndex };
  constructor(private readonly base: BaseRepository, @Optional() @Inject(DRIZZLE_DATABASE) db?: PostgresJsDatabase) {
    if (db) this.snapshot = new ResponsibilitySnapshot(db, [CLAUSE_INDEX_FIELDS, BATCH_INDEX_FIELDS]);
  }
  onModuleInit() {
    if (!this.snapshot || !this.base.configured()) return;
    const tick = () => { void this.readSnapshot(false).catch(() => this.logger.warn('责任索引后台检查失败')); };
    tick();
    this.timer = setInterval(tick, 30_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private cached?: { expires: number; value: ResponsibilityIndex };
  private loading?: Promise<ResponsibilityIndex>;
  recordCreated(row: BaseRow): void {
    const complete = this.indexedRows?.index ?? this.cached?.value;
    if (!complete) { this.queueRefresh(true); return; }
    const batches = complete.batches;
    const position: number = batches.findIndex((item: BaseRow) => item.record_id === row.record_id);
    if (position < 0) batches.push(row); else batches[position] = row;
    this.queueRefresh(true);
  }

  private async all(key: BaseTableKey, fields: string[]): Promise<BaseRow[]> {
    const rows: BaseRow[] = [];
    const tokens: Set<string> = new Set();
    let cursor: string | undefined;
    do {
      const page: RowsResult = await this.base.search(key, fields,
        { conjunction: 'and', conditions: [] }, cursor, 500);
      if (!Array.isArray(page.items)) throw new ConflictException('服务责任索引返回不完整');
      rows.push(...page.items);
      if (!page.has_more) break;
      if (!page.page_token || tokens.has(page.page_token))
        throw new ConflictException('服务责任分页异常，请刷新重试');
      tokens.add(page.page_token);
      cursor = page.page_token;
    } while (cursor);
    return rows;
  }

  private async index(refresh = false): Promise<ResponsibilityIndex> {
    if (this.snapshot) return this.readSnapshot(refresh);
    if (this.loading) return this.loading;
    if (!refresh && this.cached && this.cached.expires > Date.now()) return this.cached.value;
    this.cached = undefined;
    const pending = this.loadRows().then(rows => this.makeIndex(rows));
    this.loading = pending;
    try {
      const value: ResponsibilityIndex = await pending;
      this.cached = { value, expires: Date.now() + 30000 };
      return value;
    } finally { this.loading = undefined; }
  }

  private loadRows(): Promise<[BaseRow[], BaseRow[]]> {
    return Promise.all([
      this.all('responsibilityClauses', CLAUSE_INDEX_FIELDS),
      this.all('responsibilities', [...BATCH_INDEX_FIELDS, '起算规则', '出库单号']),
    ]);
  }

  private makeIndex([clauses, batches]: [BaseRow[], BaseRow[]]): ResponsibilityIndex {
    const clauseContracts = new Map(clauses.map(row => [row.record_id || '', text(row.fields['合同号']).trim()]));
    return { clauses, batches, clauseContracts };
  }

  private queueRefresh(manual: boolean) {
    this.snapshot?.enqueue(() => this.loadRows(), manual, () => this.logger.warn('服务责任索引重建失败，保留上一份完整索引'));
  }

  private async readSnapshot(refresh: boolean): Promise<ResponsibilityIndex> {
    const source = this.snapshot!;
    let current: Awaited<ReturnType<ResponsibilitySnapshot['read']>>;
    try { current = await source.read(); }
    catch { current = { snapshot: source.lastComplete(), stale: true, retry: true, status: 'failed' }; }
    const { snapshot } = current;
    const shouldRefresh = current.status !== 'refreshing' && (refresh || (current.stale && current.retry));
    if (shouldRefresh) this.queueRefresh(refresh);
    if (!snapshot) return {
      ...this.makeIndex([[], []]),
      snapshotStatus: current.status === 'failed' && !refresh ? 'failed' : 'preparing',
    };
    if (this.indexedRows?.rows !== snapshot.rows)
      this.indexedRows = { rows: snapshot.rows, index: this.makeIndex(snapshot.rows) };
    return {
      ...this.indexedRows.index,
      snapshotStatus: shouldRefresh ? 'refreshing' : current.status,
      snapshotUpdatedAt: new Date(snapshot.version).toISOString(),
    };
  }

  private async scope(query: ContractResponsibilityQuery): Promise<ResponsibilityScope> {
    if (query.projectId && !/^rec[a-zA-Z0-9]+$/.test(query.projectId))
      throw new BadRequestException('项目标识无效');
    const index: ResponsibilityIndex = await this.index(query.refresh);
    if (!query.projectId) return {
      index, clauses: index.clauses, batches: index.batches,
      contracts: new Set(index.clauses.map((row: BaseRow) => text(row.fields['合同号']).trim()).filter(Boolean)),
    };
    const projectId: string = query.projectId;
    const project: BaseRow | undefined = await this.base.get('projects', projectId);
    if (!project) throw new NotFoundException('项目不存在或无权访问');
    const relations: BaseRow[] = (await this.base.batchGet('contracts', ids(project.fields['项目合同关联'])))
      .filter((row: BaseRow) => ids(row.fields['关联项目']).includes(projectId));
    const numbers: Set<string> = new Set(contractNumbers(relations));
    const relationIds: Set<string> = new Set(relations.map((row: BaseRow) => row.record_id || ''));
    const batches: BaseRow[] = index.batches.filter((row: BaseRow) => {
      if (ids(row.fields['合同服务条款']).length) {
        const contract: string = batchContract(row, index.clauseContracts);
        if (contract) return numbers.has(contract);
        return ids(row.fields['历史来源项目']).includes(projectId)
          || ids(row.fields['历史项目合同关联']).some((id: string) => relationIds.has(id));
      }
      return responsibilityMatches(row, projectId, relationIds, numbers);
    });
    const contracts: Set<string> = new Set(numbers);
    for (const row of batches) {
      const contract: string = batchContract(row, index.clauseContracts);
      if (contract) contracts.add(contract);
    }
    return { index, batches, contracts,
      clauses: index.clauses.filter((row: BaseRow) => contracts.has(text(row.fields['合同号']).trim())) };
  }

  /** Reuse the same contract/batch scope as project responsibility cards, in one bulk read. */
  async mayHaveProjectState(state: string, demo = false): Promise<boolean> {
    if (state === '初始化') return true;
    const index = await this.index();
    if (index.snapshotStatus && !index.snapshotUpdatedAt)
      throw new ConflictException('服务责任状态正在更新，请稍后重试');
    const candidates = index.batches.filter((row) => projectServiceState([{
      status: text(row.fields['责任状态']), verified: text(row.fields['资料核实状态']) === '已核实',
      start: date(row.fields['服务开始日期']), end: date(row.fields['服务结束日期']),
    }], date(Date.now())) === state);
    // The shared legacy index need not carry environment flags. Verify candidate flags live;
    // demo batches must not force a full scan of the formal project catalogue.
    for (let offset = 0; offset < candidates.length; offset += 100) {
      const rows = await this.base.batchGet('responsibilities', candidates.slice(offset, offset + 100).map((row) => row.record_id));
      if (rows.some((row) => (row.fields['演示数据'] === true) === demo)) return true;
    }
    return false;
  }

  async projectStates(projects: BaseRow[]): Promise<Map<string, ProjectServiceState | undefined>> {
    const result = new Map<string, ProjectServiceState | undefined>();
    if (!projects.length) return result;
    const scoped = projects.filter((row) => ids(row.fields['项目合同关联']).length
      || ids(row.fields['历史服务责任']).length);
    for (const row of projects) result.set(row.record_id, '初始化');
    if (!scoped.length) return result;
    const index = await this.index();
    if (index.snapshotStatus && !index.snapshotUpdatedAt) {
      for (const row of scoped) result.set(row.record_id, undefined);
      return result;
    }
    const relations = await this.base.batchGet('contracts', scoped.flatMap((row) => ids(row.fields['项目合同关联'])));
    for (const project of scoped) {
      const own = relations.filter((row) => ids(row.fields['关联项目']).includes(project.record_id));
      const relationIds = new Set(own.map((row) => row.record_id));
      const numbers = new Set(contractNumbers(own));
      const batches = index.batches.filter((row) => {
        if (ids(row.fields['合同服务条款']).length) {
          const no = batchContract(row, index.clauseContracts);
          if (no) return numbers.has(no);
        }
        return responsibilityMatches(row, project.record_id, relationIds, numbers);
      });
      result.set(project.record_id, projectServiceState(batches.map((row) => ({
        status: text(row.fields['责任状态']), verified: text(row.fields['资料核实状态']) === '已核实',
        start: date(row.fields['服务开始日期']), end: date(row.fields['服务结束日期']),
      })), date(Date.now())));
    }
    return result;
  }

  private offset(cursor?: string): number {
    if (cursor && !/^\d{1,8}$/.test(cursor)) throw new BadRequestException('分页位置无效');
    return Number(cursor || 0);
  }

  private matchesContract(no: string, clauses: BaseRow[], query: ContractResponsibilityQuery): boolean {
    return (!query.contractType || clauses.some((row: BaseRow) => text(row.fields['合同类型']) === query.contractType))
      && (!query.clauseStatus || clauses.some((row: BaseRow) => text(row.fields['条款核实状态']) === query.clauseStatus));
  }

  private matchingRows(no: string, clauses: BaseRow[], batches: BaseRow[], query: ContractResponsibilityQuery): BaseRow[] {
    const search: string = query.search?.trim().toLocaleLowerCase() || '';
    const contractHit: boolean = !search || no.toLocaleLowerCase().includes(search)
      || clauses.some((row: BaseRow) => text(row.fields['条款名称']).toLocaleLowerCase().includes(search));
    return batches.filter((row: BaseRow) => matchesBatch(row, query)
      && (contractHit || ['服务责任名称', '批次号'].some((key: string) =>
        text(row.fields[key]).toLocaleLowerCase().includes(search))));
  }

  async list(query: ContractResponsibilityQuery): Promise<ContractResponsibilityResult> {
    const scope: ResponsibilityScope = await this.scope(query);
    const clauseMap: Map<string, BaseRow[]> = new Map();
    const batchMap: Map<string, BaseRow[]> = new Map();
    for (const row of scope.clauses) {
      const no: string = text(row.fields['合同号']).trim();
      if (no) {
        const group: BaseRow[] | undefined = clauseMap.get(no);
        if (group) group.push(row); else clauseMap.set(no, [row]);
      }
    }
    for (const row of scope.batches) {
      const no: string = batchContract(row, scope.index.clauseContracts);
      const group: BaseRow[] | undefined = batchMap.get(no);
      if (group) group.push(row); else batchMap.set(no, [row]);
      if (no) scope.contracts.add(no);
    }
    const lifecycleFilter: boolean = Boolean(query.type || query.status || query.verification || query.expiry || query.recordSource);
    const groups: ContractResponsibilityGroup[] = [];
    for (const contractNo of scope.contracts) {
      const clauses: BaseRow[] = clauseMap.get(contractNo) ?? [];
      if (!this.matchesContract(contractNo, clauses, query)) continue;
      const contractBatches: BaseRow[] = batchMap.get(contractNo) ?? [];
      const batches: BaseRow[] = this.matchingRows(contractNo, clauses, contractBatches, query);
      const search: string = query.search?.trim().toLocaleLowerCase() || '';
      const contractHit: boolean = !search || contractNo.toLocaleLowerCase().includes(search)
        || clauses.some((row: BaseRow) => text(row.fields['条款名称']).toLocaleLowerCase().includes(search));
      if ((lifecycleFilter && !batches.length) || (!contractHit && !batches.length)) continue;
      groups.push({ contractNo, clauseCount: clauses.length,
        clause: clauses.length === 1 ? projectRow(clauses[0], {
          nameField: '条款名称', fields: RESPONSIBILITY_CLAUSE_FIELDS.filter((f) => CLAUSE_INDEX_FIELDS.includes(f.key)),
        }) : undefined,
        batchCount: batches.length,
        registeredOutboundNumbers: [...new Set(contractBatches.map(row => text(row.fields['出库单号']).trim()).filter(Boolean))],
        activeCount: batches.filter((row: BaseRow) => text(row.fields['责任状态']) === '服务中').length,
        pendingCount: batches.filter((row: BaseRow) => !text(row.fields['责任状态']) || text(row.fields['责任状态']).includes('核实')
          || text(row.fields['资料核实状态']) === '待核实').length,
      });
    }
    const collator = new Intl.Collator('zh-CN', { numeric: true });
    groups.sort((a: ContractResponsibilityGroup, b: ContractResponsibilityGroup) =>
      collator.compare(a.contractNo, b.contractNo));
    const offset: number = this.offset(query.cursor), size: number = query.pageSize ?? 12;
    const end: number = offset + size;
    return { items: groups.slice(offset, end), total: groups.length, hasMore: end < groups.length,
      snapshotStatus: scope.index.snapshotStatus, snapshotUpdatedAt: scope.index.snapshotUpdatedAt,
      nextCursor: end < groups.length ? String(end) : undefined,
      unassignedCount: query.contractType || query.clauseStatus ? 0
        : this.matchingRows('', [], batchMap.get('') ?? [], query).length };
  }

  async batches(query: ContractResponsibilityBatchQuery): Promise<ContractResponsibilityBatchResult> {
    if (!query.unassigned && !query.contractNo?.trim()) throw new BadRequestException('请选择合同');
    const scope: ResponsibilityScope = await this.scope(query);
    const no: string = query.unassigned ? '' : query.contractNo?.trim() || '';
    const clauses: BaseRow[] = scope.clauses.filter((row: BaseRow) => text(row.fields['合同号']).trim() === no);
    if (query.projectId && no && !scope.contracts.has(no)) throw new NotFoundException('项目未关联该合同');
    const candidates: BaseRow[] = scope.batches.filter((row: BaseRow) => batchContract(row, scope.index.clauseContracts) === no);
    const rows: BaseRow[] = this.matchesContract(no, clauses, query)
      ? this.matchingRows(no, clauses, candidates, query) : [];
    rows.sort((a: BaseRow, b: BaseRow) => (b.record_id || '').localeCompare(a.record_id || ''));
    const offset: number = this.offset(query.cursor), size: number = query.pageSize ?? 20;
    const selectedIds: string[] = rows.slice(offset, offset + size).map((row: BaseRow) => row.record_id || '');
    const selected = rows.slice(offset, offset + size);
    // A snapshot published by this release contains the same columns as the batch cards.
    const details: BaseRow[] = scope.index.snapshotUpdatedAt && this.snapshot?.hasDetails(scope.index.snapshotUpdatedAt)
      ? selected : await this.base.batchGet('responsibilities', selectedIds).catch(error => {
        if (!scope.index.snapshotUpdatedAt) throw error;
        return selected;
      });
    const byId: Map<string, BaseRow> = new Map(details.map((row: BaseRow) => [row.record_id || '', row]));
    const items: BusinessRecord[] = selectedIds.flatMap((id: string) => {
      const row: BaseRow | undefined = byId.get(id);
      return row ? [projectRow(row, { nameField: '服务责任名称', fields: RESPONSIBILITY_FIELDS.filter((field) =>
        ['合同号', '起算规则', '出库单号', '服务开始日期', '服务结束日期', '记录来源'].includes(field.key)) })] : [];
    });
    for (const item of items) {
      if (no) item.values['合同号'] = no;
      item.values['记录来源'] ||= '历史资料待核实';
    }
    return { items, total: rows.length, contractNo: no || undefined, unassigned: Boolean(query.unassigned),
      hasMore: offset + size < rows.length, nextCursor: offset + size < rows.length ? String(offset + size) : undefined };
  }

  async clause(id: string, query: ContractResponsibilityQuery): Promise<BusinessRecord> {
    if (!/^rec[a-zA-Z0-9]+$/.test(id)) throw new BadRequestException('条款标识无效');
    const scope: ResponsibilityScope = await this.scope(query);
    if (!scope.clauses.some((row: BaseRow) => row.record_id === id)) throw new NotFoundException('条款不存在或未关联该项目');
    const row: BaseRow | undefined = await this.base.get('responsibilityClauses', id);
    if (!row) throw new NotFoundException('条款不存在或无权访问');
    return projectRow(row, { nameField: '条款名称', fields: RESPONSIBILITY_CLAUSE_FIELDS });
  }
}
