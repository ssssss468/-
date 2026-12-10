import { Injectable, Inject } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { contract } from './legacy/database/schema';
import { DeliveryBaseReader } from './base-reader.service';
import { text } from '../service-center/base-value';
import type { BaseRow } from '../service-center/base-value';

/** ERP 销售合同（CRM Base「合同」表）只读坐标。 */
export const ERP_CONTRACT_SOURCE = {
  base: 'Ltr8bojQVasP7lscpSdchdwZndg',
  table: 'tbl49ATfgTedCzwq',
} as const;

export interface ErpContractItem {
  recordId: string;
  docNo: string;
  title: string;
  customerName: string | null;
  approvalStatus: string;
  owner: string | null;
}

@Injectable()
export class ErpContractService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
    private readonly base: DeliveryBaseReader,
  ) {}

  /** 关键字搜索 ERP 合同（合同号/标题/客户名称），内存过滤 + 分页。 */
  async search(keyword: string, page: number, pageSize: number) {
    const kw = keyword.trim().toLowerCase();
    const rows = await this.readAll();
    const matched = kw
      ? rows.filter((r) => {
          const hay = [
            text(r.fields['合同号']),
            text(r.fields['合同标题']),
            text(r.fields['客户名称']),
          ]
            .join('\n')
            .toLowerCase();
          return hay.includes(kw);
        })
      : rows;
    const total = matched.length;
    const start = Math.max(0, (page - 1) * pageSize);
    const items: ErpContractItem[] = matched
      .slice(start, start + pageSize)
      .map((row) => ({
        recordId: row.record_id ?? '',
        docNo: text(row.fields['合同号']).trim(),
        title: text(row.fields['合同标题']).trim(),
        customerName: text(row.fields['客户名称']).trim() || null,
        approvalStatus: text(row.fields['审批状态']).trim(),
        owner: text(row.fields['合同负责人']).trim() || null,
      }))
      .filter((item) => item.docNo !== '');
    return { items, total, page, pageSize, hasMore: start + pageSize < total };
  }

  /**
   * 把选中的 ERP 合同落到本地 dly_contract（按 docNo 幂等复用）。
   * 建单链路（create-context 与创建校验）只认本地行，必须先落地再建单。
   * 仅映射 Base 已确认字段；状态固定 effective（ERP 合同以审批通过为有效），
   * 施工/调试要求与订单由建单人按 ERP 订单数据继续校验，这里不伪造。
   */
  async ensureLocal(item: ErpContractItem): Promise<{ contractId: string; created: boolean }> {
    const docNo = item.docNo.trim();
    const existing = await this.db
      .select({ id: contract.id })
      .from(contract)
      .where(and(eq(contract.docNo, docNo), eq(contract.docType, 'sales_contract')))
      .limit(1);
    if (existing.length) return { contractId: existing[0].id, created: false };
    const inserted = await this.db
      .insert(contract)
      .values({
        docNo,
        docType: 'sales_contract',
        title: item.title || docNo,
        status: 'effective',
        remark: 'ERP合同选择时自动同步',
      })
      .onConflictDoNothing()
      .returning({ id: contract.id });
    if (inserted.length) return { contractId: inserted[0].id, created: true };
    const retry = await this.db
      .select({ id: contract.id })
      .from(contract)
      .where(and(eq(contract.docNo, docNo), eq(contract.docType, 'sales_contract')))
      .limit(1);
    if (!retry.length) throw new Error('销售合同同步失败，请重试');
    return { contractId: retry[0].id, created: false };
  }

  private async readAll(): Promise<BaseRow[]> {
    const rows: BaseRow[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 60; page++) {
      const data = await this.base.search(
        'erpContracts',
        ['合同号', '合同标题', '客户名称', '审批状态', '合同负责人'],
        undefined,
        cursor,
        500,
      );
      rows.push(...(data.items ?? []));
      if (!data.has_more) return rows;
      if (!data.page_token) break;
      cursor = data.page_token;
    }
    return rows;
  }
}
