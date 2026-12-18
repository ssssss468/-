import { Injectable, Logger } from '@nestjs/common';
import type { ContractDocumentChange, ContractOutboundChange, ResponsibilitySyncResult } from '@shared/api.interface';
import { BaseRepository } from '../service-center/base.repository';
import { text, type BaseRow } from '../service-center/base-value';
import { ContractSourceClient } from './contract-source.client';
import { ContractOcrService } from './contract-ocr.service';
import { ResponsibilitySyncStore, type SyncJob, type SyncKind } from './sync-store';
import { batchPlan, clauseValues, fingerprint, requestToken } from './responsibility-sync.plan';

interface Cursor { floor?: string; since: string; until?: string; cursor: string }
@Injectable()
export class ResponsibilitySyncService {
  private readonly logger = new Logger(ResponsibilitySyncService.name);
  constructor(private readonly source: ContractSourceClient, private readonly ocr: ContractOcrService,
    private readonly store: ResponsibilitySyncStore, private readonly base: BaseRepository) {}
  async status() {
    return { ocrMode: process.env.AISERVICE_CONTRACT_OCR_MODE || 'off', batchMode: process.env.AISERVICE_BATCH_SYNC_MODE || 'off',
      jobs: await this.store.status() };
  }

  async run(kind: SyncKind): Promise<ResponsibilitySyncResult> {
    const mode = kind === 'documents' ? process.env.AISERVICE_CONTRACT_OCR_MODE : process.env.AISERVICE_BATCH_SYNC_MODE;
    if (!['enabled','demo'].includes(mode || '')) throw new Error('每日责任任务尚未启用');
    const result: ResponsibilitySyncResult = { discovered: 0, written: 0, pending: 0, failed: 0, baseline: false };
    const token = await this.store.lock(kind);
    if (!token) throw new Error('同类责任任务正在运行');
    const started = Date.now();
    try {
      const previous = await this.store.state(`cursor:${kind}`);
      // First run validates source access, then baselines at enable time. No historical mass rewrite.
      if (!previous) {
        const now = new Date().toISOString();
        if (kind === 'documents') await this.source.documents(now, now, '');
        else await this.source.outbounds(now, now, '');
        await this.store.checkpoint(kind, JSON.stringify({ floor: now, since: now, cursor: '' }));
        result.baseline = true;
      } else {
        const current: Cursor = JSON.parse(previous.result) as Cursor;
        const until = current.until || new Date().toISOString();
        let cursor = current.cursor;
        // Save each page's queue BEFORE its cursor; on failure it is safe to read the page again.
        for (let page = 0; page < 50; page++) {
          const response = kind === 'documents' ? await this.source.documents(current.since, until, cursor)
            : await this.source.outbounds(current.since, until, cursor);
          if (!Array.isArray(response.items) || response.until !== until || response.nextCursor === cursor)
            throw new Error('增量分页返回格式异常或游标未前进');
          const known = kind === 'documents' ? await this.store.knownDocuments(response.items.map(item => item.id)) : new Map<string, string>();
          for (const item of response.items) {
            if (!item.id || !item.updatedAt) throw new Error('增量事件缺少稳定标识');
            if (mode === 'demo' && !item.contractNo.startsWith('DEMO-')) continue;
            const content = kind === 'documents'
              ? { files: [...(item as ContractDocumentChange).files].sort(), contractNo: item.contractNo, updatedAt: item.updatedAt } : item;
            if (kind === 'documents' && (known.get(item.id) === fingerprint(content)
              || (!(item as ContractDocumentChange).files.length && !known.has(item.id)))) continue;
            if (await this.store.enqueue(kind, item.id, fingerprint(content), item)) result.discovered++;
          }
          await this.store.assertLock(kind, token);
          if (!response.nextCursor) {
            // A full-day overlap absorbs delayed imports/backdated synchronization timestamps.
            await this.store.checkpoint(kind, JSON.stringify({ floor: current.floor, since: new Date(Math.max(Date.parse(current.floor || current.since), Date.parse(until) - 86400000)).toISOString(), cursor: '' }));
            break;
          }
          cursor = response.nextCursor;
          await this.store.checkpoint(kind, JSON.stringify({ floor: current.floor, since: current.since, until, cursor }));
        }
      }
      const jobs = await this.store.jobs(kind, kind === 'documents' ? 60 : 500);
      for (const job of jobs) {
        if (Date.now() - started > 20 * 60 * 1000) break;
        await this.store.assertLock(kind, token);
        try {
          const outcome = kind === 'documents' ? await this.processDocument(job) : await this.processOutbound(job);
          await this.store.finish(job, outcome.pending ? 'pending' : 'done', outcome);
          if (outcome.pending) result.pending++;
          else if (outcome.written) result.written++;
        } catch {
          // No raw provider error, text, credentials or signed URLs in logs.
          await this.store.finish(job, 'retry', { message: '调用或写入失败；按生成键重查后重试' }, true);
          result.failed++;
        }
      }
      this.logger.log(JSON.stringify({ task: kind, ...result }));
      return result;
    } finally { await this.store.unlock(kind, token); }
  }

  private async findClause(contractNo: string): Promise<BaseRow[]> {
    const rows = await this.base.search('responsibilityClauses', ['合同号'],
      { conjunction: 'and', conditions: [{ field_name: '合同号', operator: 'is', value: [contractNo] }] }, undefined, 2);
    // Empty field_names is not consistently interpreted by Base; fetch full rows explicitly.
    return this.base.batchGet('responsibilityClauses', (rows.items || []).map((row) => row.record_id || ''));
  }

  private async processDocument(job: SyncJob): Promise<{ pending?: string; written?: string; candidate?: unknown }> {
    const change = JSON.parse(job.payload) as ContractDocumentChange;
    if (!change.files.length) return { pending: '归档扫描件缺失，保留既有条款待检查' };
    const clauses = await this.findClause(change.contractNo);
    if (clauses.length > 1) return { pending: '合同服务条款不唯一' };
    const existing = clauses[0];
    const version = 'OCR-v1-' + job.fingerprint.slice(0, 16);
    if (existing && text(existing.fields['条款版本']) === version) return {};
    // Persist parsed text/candidate before attempting Base writes, so retries never lose OCR results.
    const cacheKey = `ocr-result:${job.fingerprint}:${change.contractNo}`;
    const saved = await this.store.state(cacheKey);
    const extracted = saved ? JSON.parse(saved.result) as Awaited<ReturnType<ContractOcrService['extract']>> : await this.ocr.extract(change);
    if (!saved) await this.store.cache(cacheKey, extracted);
    if (existing && (text(existing.fields['条款核实状态']) !== '待核实' || !text(existing.fields['备注']).startsWith('[AUTO-OCR:v1]')))
      return { pending: '原有人工或已核实条款不覆盖；新版本候选已保存', candidate: extracted.terms };
    const values = clauseValues(change.contractNo, extracted.terms, version);
    const row = await this.base.writeResponsibilitySync('responsibilityClauses', values,
      requestToken(`clause:${change.contractNo}:${job.fingerprint}`), existing?.record_id);
    return { written: row.record_id };
  }

  private async processOutbound(job: SyncJob): Promise<{ pending?: string; written?: string }> {
    const source = JSON.parse(job.payload) as ContractOutboundChange;
    if (!source.contractNo.trim() || !source.batchNo.trim()) return { pending: '缺少合同号或出库单号' };
    const clauses = await this.findClause(source.contractNo);
    if (clauses.length !== 1) return { pending: clauses.length ? '合同服务条款不唯一' : '等待合同服务条款；业务事件已独立接收' };
    let plan: ReturnType<typeof batchPlan>;
    try { plan = batchPlan(source, clauses[0]); } catch (error: unknown) {
      return { pending: error instanceof Error ? error.message : '业务起算条件未满足' };
    }
    const matches = await this.base.search('responsibilities', ['合同号'],
      { conjunction: 'and', conditions: [{ field_name: '责任生成键', operator: 'is', value: [plan.key] }] }, undefined, 2);
    if ((matches.items?.length || 0) > 1) return { pending: '同批责任生成键重复，停止写入' };
    const previous = matches.items?.[0]?.record_id ? await this.base.get('responsibilities', matches.items[0].record_id) : undefined;
    if (previous) {
      if (text(previous.fields['来源系统']) !== '合同平台每日增量' || text(previous.fields['条款版本']) !== text(plan.values['条款版本']))
        return { pending: '已有责任来源或条款版本变化，保留原记录待核对' };
      if (previous.fields['服务开始日期'] === plan.values['服务开始日期'] && previous.fields['服务结束日期'] === plan.values['服务结束日期']) return {};
      // Keep immutable clause snapshot; only correct dates from the same source and clause version.
      plan.values['条款快照'] = text(previous.fields['条款快照']);
      plan.values['备注'] = (text(previous.fields['备注']) + '\n日期修正：' + JSON.stringify({ before: {
        start: previous.fields['服务开始日期'], end: previous.fields['服务结束日期'] },
        after: { start: plan.values['服务开始日期'], end: plan.values['服务结束日期'] }, sourceUpdatedAt: source.updatedAt })).slice(-20000);
    }
    const values = previous ? Object.fromEntries(Object.entries(plan.values).filter(([name]) => ['合同号','触发日期','服务开始日期','服务结束日期','起算事件及凭据','备注'].includes(name))) : plan.values;
    const row = await this.base.writeResponsibilitySync('responsibilities', values,
      requestToken(plan.key), previous?.record_id);
    return { written: row.record_id };
  }
}
