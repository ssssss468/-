import { BadGatewayException, Injectable, Inject } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { contract } from './legacy/database/schema';
import { readContractDeliverySource } from '@shared/delivery-source/delivery-fields';

/**
 * 销售合同数据源：合同管理系统应用（app_17fsgyg2pwy）的「合同台账总表」。
 * 通过该应用暴露的开放接口 GET /openapi/v1/contracts 读取（平台网关 API Key 鉴权）。
 * 环境变量：
 * - CONTRACT_OPENAPI_URL：完整接口地址（含 https），如 https://<合同应用域名>/openapi/v1/contracts
 * - CONTRACT_OPENAPI_KEY：合同应用签发的 OpenAPI Key
 */
export const CONTRACT_OPENAPI_SOURCE = {
  appId: 'app_17fsgyg2pwy',
  path: '/openapi/v1/contracts',
} as const;

export interface ErpContractItem {
  recordId: string;
  docNo: string;
  title: string;
  customerName: string | null;
  approvalStatus: string;
  owner: string | null;
  /** ERP 订单销售员姓名（销售员无平台账号时用姓名展示）。 */
  salesName?: string | null;
}

interface LedgerContractRow {
  id: string;
  crmContractNo: string;
  projectName: string;
  customerName: string;
  salesperson: string;
  contractType: string;
  contractStatus?: string;
}

interface LedgerQueryResult {
  items: LedgerContractRow[];
  total: number;
}

@Injectable()
export class ErpContractService {
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  /** 关键字搜索合同台账（合同号/客户名称/项目名），透传分页。 */
  async search(keyword: string, page: number, pageSize: number) {
    const data = await this.queryLedger(keyword, page, pageSize);
    const items: ErpContractItem[] = (data.items ?? [])
      .map((row) => ({
        recordId: String(row.id ?? ''),
        docNo: String(row.crmContractNo ?? '').trim(),
        title: String(row.projectName ?? '').trim() || String(row.customerName ?? '').trim(),
        customerName: String(row.customerName ?? '').trim() || null,
        approvalStatus: String(row.contractStatus ?? ''),
        owner: String(row.salesperson ?? '').trim() || null,
        salesName: String(row.salesperson ?? '').trim() || null,
      }))
      .filter((item) => item.docNo !== '' && item.recordId !== '');
    return { items, total: data.total ?? items.length, page, pageSize, hasMore: page * pageSize < (data.total ?? 0) };
  }

  /**
   * 把选中的合同落到本地 dly_contract（按 docNo 幂等复用）。
   * 建单链路（create-context 与创建校验）只认本地行，必须先落地再建单。
   */
  async ensureLocal(item: ErpContractItem): Promise<{ contractId: string; created: boolean }> {
    const docNo = item.docNo.trim();
    const salesName = String(item.salesName ?? '').trim();
    const existing = await this.db
      .select({ id: contract.id, deliverySource: contract.deliverySource })
      .from(contract)
      .where(and(eq(contract.docNo, docNo), eq(contract.docType, 'sales_contract')))
      .limit(1);
    if (existing.length) {
      const row = existing[0];
      // 存量行回填：ERP 带来销售员姓名而本地来源没有时补写（不覆盖人工指定的 salesUserId）
      const current = readContractDeliverySource(row.deliverySource);
      if (salesName && !current.salesName && !current.salesUserId) {
        await this.db
          .update(contract)
          .set({
            deliverySource: readContractDeliverySource({ ...current, salesName }),
            updatedAt: new Date(),
          })
          .where(eq(contract.id, row.id));
      }
      return { contractId: row.id, created: false };
    }
    const inserted = await this.db
      .insert(contract)
      .values({
        docNo,
        docType: 'sales_contract',
        title: item.title || docNo,
        status: 'effective',
        remark: 'ERP合同选择时自动同步',
        deliverySource: readContractDeliverySource({
          salesName: String(item.salesName ?? '').trim(),
        }),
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

  private async queryLedger(keyword: string, page: number, pageSize: number): Promise<LedgerQueryResult> {
    const base = process.env.CONTRACT_OPENAPI_URL;
    const apiKey = process.env.CONTRACT_OPENAPI_KEY;
    if (!base || !apiKey) throw new BadGatewayException('合同台账接口尚未配置，请联系管理员');
    const url = new URL(base);
    if (!url.pathname.endsWith(CONTRACT_OPENAPI_SOURCE.path)) {
      url.pathname = url.pathname.replace(/\/+$/, '') + CONTRACT_OPENAPI_SOURCE.path;
    }
    url.searchParams.set('keyword', keyword);
    url.searchParams.set('page', String(page));
    url.searchParams.set('pageSize', String(pageSize));
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Authorization: 'Bearer ' + apiKey, Accept: 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new BadGatewayException('合同台账服务暂不可用，请稍后重试');
    }
    if (response.status === 401 || response.status === 403) throw new BadGatewayException('合同台账接口鉴权失败，请检查 API Key 配置');
    if (!response.ok) throw new BadGatewayException('合同台账接口异常（HTTP ' + response.status + '），请稍后重试');
    const payload: unknown = await response.json().catch(() => null);
    const data = payload && typeof payload === 'object' && 'items' in payload ? (payload as LedgerQueryResult) : null;
    if (!data || !Array.isArray(data.items)) throw new BadGatewayException('合同台账接口返回格式异常');
    return data;
  }
}
