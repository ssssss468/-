import { BadGatewayException, BadRequestException, ConflictException, Injectable, Inject } from '@nestjs/common';
import { and, desc, eq, inArray, isNotNull, or } from 'drizzle-orm';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { contract, ticket } from './legacy/database/schema';
import { readContractDeliverySource } from '@shared/delivery-source/delivery-fields';
import { mapErpContractRequirements, type ErpContractSource } from '@shared/delivery-source/erp-contract-source';
import { ERP_CONTRACT_APPROVED_STATUS, erpContractStatusRejectMessage } from '@shared/delivery-source/erp-contract-status';

/**
 * 销售合同数据源：金蝶云星空 K3Cloud WebAPI（2026-12-15 用户指定，从 ERP 直取）。
 * 取「销售合同列表」CRM_Contract：单据编号 FBillNo 以 AKE 开头（返回全部单据状态，仅「通过」C 状态可选）。
 * 工程项目名 F_ora_Assistant3 存的是辅助资料条目内码（FEntryID），
 * 需批量到 BOS_ASSISTANTDATA_DETAIL 反查 FDATAVALUE 得到项目显示名。
 * 下拉展示格式：合同号 + 工程项目（如 AKE-X202301-0001 佛山德鸿文汇创意园）。
 * 环境变量（2026-12-15 起用 99994 凭据）：
 * - ERP_K3CLOUD_URL / ERP_K3CLOUD_ACCT_ID / ERP_K3CLOUD_USERNAME / ERP_K3CLOUD_APP_ID / ERP_K3CLOUD_APP_SECRET
 */
export const CONTRACT_K3CLOUD_SOURCE = {
  formId: 'CRM_Contract',
  assistantFormId: 'BOS_ASSISTANTDATA_DETAIL',
  /** 合同信息分录（合同明细）字段实体。 */
  entryKey: 'FCRMContractEntry',
  /** 合同号前缀 + 已审核状态过滤 */
  docNoPrefix: 'AKE',
  approvedStatus: ERP_CONTRACT_APPROVED_STATUS,
} as const;

/** 金蝶合同明细产品类型（FRowType）枚举值 → 中文标签。 */
const CONTRACT_ROW_TYPE_LABELS: Record<string, string> = {
  Standard: '标准产品',
  Parent: '套件父项',
  Son: '套件子项',
  Service: '服务',
};

export interface ErpContractMaterialRow {
  productType: string;
  serviceMaterialCode: string;
  materialList: string;
  specification: string;
  quantity: number;
}

export interface ErpContractItem {
  /** 金蝶合同内码（CRM_Contract.FID） */
  recordId: string;
  /** 合同号（FBillNo，AKE 开头） */
  docNo: string;
  /** 工程项目名（下拉展示 = docNo + title） */
  title: string;
  customerName: string | null;
  approvalStatus: string;
  owner: string | null;
  /** ERP 订单销售员姓名（销售员无平台账号时用姓名展示）。 */
  salesName?: string | null;
  /** 销售员移动电话（DB_Person 按 BD_Saler.员工编码反查）。 */
  salesPhone?: string | null;
  /** ERP 订单交货地点（CRM_Contract.F_ora_Remarks1）。 */
  deliveryAddress?: string | null;
  requirementIssues?: string[];
}

interface LedgerQueryResult {
  items: LedgerContractRow[];
  total: number;
}

interface SalerInfo {
  name: string;
  empNumber: string;
  mobile: string;
}

interface LedgerContractRow {
  id: string;
  crmContractNo: string;
  projectName: string;
  customerName: string;
  salesperson: string;
  salesMobile: string;
  contractType: string;
  contractStatus?: string;
  constructionValue: string;
  debuggingValue: string;
  acceptanceValue: string;
  deliveryAddress: string;
}

export interface ErpContractSearchResult {
  items: ErpContractItem[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

const K3_QUERY_CACHE_TTL = 120_000;

@Injectable()
export class ErpContractService {
  private readonly k3QueryCache = new Map<string, { expires: number; value: unknown }>();
  private readonly searchCache = new Map<string, { expires: number; value: ErpContractSearchResult }>();
  private readonly searchPending = new Map<string, Promise<ErpContractSearchResult>>();
  constructor(
    @Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase,
  ) {}

  /** 按项目查询关联销售合同：合同已回写 projectId，或交付工单同时关联该项目与合同。 */
  async searchByProject(projectId: string, page: number, pageSize: number): Promise<ErpContractSearchResult> {
    const pid = projectId.trim();
    if (!pid) return { items: [], total: 0, page, pageSize, hasMore: false };
    return this.searchProjectUncached(pid, page, pageSize);
  }

  private async searchProjectUncached(projectId: string, page: number, pageSize: number): Promise<ErpContractSearchResult> {
    const ticketRows = await this.db
      .select({ contractId: ticket.contractId })
      .from(ticket)
      .where(and(eq(ticket.projectId, projectId), isNotNull(ticket.contractId)));
    const ticketContractIds = [...new Set(ticketRows
      .map((row: { contractId: string | null }) => row.contractId)
      .filter((id: string | null): id is string => Boolean(id)))];
    const scope = ticketContractIds.length
      ? or(eq(contract.projectId, projectId), inArray(contract.id, ticketContractIds))
      : eq(contract.projectId, projectId);
    const rows = await this.db
      .select()
      .from(contract)
      .where(and(eq(contract.docType, 'sales_contract'), scope))
      .orderBy(desc(contract.createdAt))
      .limit(100);
    const items: ErpContractItem[] = [];
    const seen = new Set<string>();
    for (const row of rows) {
      const docNo = row.docNo.trim();
      if (!docNo || seen.has(docNo.toUpperCase())) continue;
      seen.add(docNo.toUpperCase());
      let item: ErpContractItem | null = null;
      if (/^AKE/i.test(docNo)) {
        const exact = await this.search(docNo, 1, 1, true);
        item = exact.items.find((candidate: ErpContractItem) =>
          candidate.docNo.toUpperCase() === docNo.toUpperCase()) ?? null;
      }
      if (!item) {
        const source = readContractDeliverySource(row.deliverySource);
        const salesName = source.salesName || null;
        item = {
          recordId: row.crmDocId ?? '',
          docNo,
          title: row.title || docNo,
          customerName: null,
          approvalStatus: '',
          owner: salesName,
          salesName,
        };
      }
      items.push(item);
    }
    const total = items.length;
    const start = (page - 1) * pageSize;
    return {
      items: items.slice(start, start + pageSize),
      total,
      page,
      pageSize,
      hasMore: page * pageSize < total,
    };
  }

  /** 关键字搜索合同（合同号/项目名），透传分页。下拉展示 = docNo + title（合同号+工程项目）。 */
  async search(keyword: string, page: number, pageSize: number, exactContractNo = false): Promise<ErpContractSearchResult> {
    const cacheKey = [keyword, page, pageSize, exactContractNo].join('|');
    const cached = this.searchCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) return cached.value;
    const pending = this.searchPending.get(cacheKey);
    if (pending) return pending;
    const promise = this.searchUncached(keyword, page, pageSize, exactContractNo)
      .then((value) => {
        if (this.searchCache.size >= 200) this.searchCache.clear();
        this.searchCache.set(cacheKey, { expires: Date.now() + K3_QUERY_CACHE_TTL, value });
        return value;
      })
      .finally(() => this.searchPending.delete(cacheKey));
    this.searchPending.set(cacheKey, promise);
    return promise;
  }

  private async searchUncached(keyword: string, page: number, pageSize: number, exactContractNo: boolean): Promise<ErpContractSearchResult> {
    const data = await this.queryLedger(keyword, page, pageSize, exactContractNo);
    const items: ErpContractItem[] = data.items
      .filter((row) => Boolean(row.crmContractNo) && /^\d+$/.test(row.id))
      .map((row) => ({
      recordId: row.id,
      docNo: row.crmContractNo,
      title: row.projectName || row.customerName || row.crmContractNo,
      customerName: row.customerName || null,
      approvalStatus: row.contractStatus ?? '',
      owner: row.salesperson || null,
      salesName: row.salesperson || null,
      salesPhone: row.salesMobile || null,
      deliveryAddress: row.deliveryAddress || null,
      requirementIssues: mapErpContractRequirements(row).issues,
    }));
    return { items, total: data.total, page, pageSize, hasMore: page * pageSize < data.total };
  }

  /**
   * 把选中的合同落到本地 dly_contract（按 docNo 幂等复用）。
   * 建单链路（create-context 与创建校验）只认本地行，必须先落地再建单。
   */
  async ensureLocal(item: ErpContractItem): Promise<{ contractId: string; created: boolean }> {
    const docNo = item.docNo.trim();
    const recordId = String(item.recordId ?? '').trim();
    if (!/^AKE/i.test(docNo) || docNo.length > 200 || !/^\d+$/.test(recordId))
      throw new BadRequestException('请选择有效的ERP销售合同后重新同步');
    const canonicalRows = await this.k3Call<unknown[][]>('Kingdee.BOS.WebApi.ServicesStub.DynamicFormService.ExecuteBillQuery.common.kdsvc', {
      data: JSON.stringify({
        FormId: CONTRACT_K3CLOUD_SOURCE.formId,
        FieldKeys: 'FID,FBillNo,F_ora_Assistant3,FDocumentStatus,FSalerId,FCustId,F_QWZE_Combo_8ls,F_QWZE_Combo_izf,F_QWZE_Combo_fmu,F_ora_Remarks1',
        FilterString: `FBillNo='${docNo.replace(/'/g, "''")}'`,
        TopRowCount: 2,
        Limit: 2,
      }),
    });
    if (!Array.isArray(canonicalRows) || canonicalRows.some(row => !Array.isArray(row)))
      throw new BadGatewayException('金蝶 ERP 合同校验失败，请稍后重试');
    if (canonicalRows.length !== 1 || String(canonicalRows[0][0] ?? '') !== recordId ||
      String(canonicalRows[0][1] ?? '').trim() !== docNo)
      throw new BadRequestException('ERP销售合同不存在或合同号不唯一，请重新选择');
    const statusReject = erpContractStatusRejectMessage(String(canonicalRows[0][3] ?? ''));
    if (statusReject) throw new BadRequestException(statusReject);
    const [canonical] = await this.toLedgerRows(canonicalRows);
    const mapping = mapErpContractRequirements(canonical);
    const materialRows = await this.queryContractEntries(recordId);
    const erpSource: ErpContractSource = {
      system: 'kingdee', formId: 'CRM_Contract', recordId, contractNo: docNo,
      constructionValue: canonical.constructionValue,
      debuggingValue: canonical.debuggingValue,
      acceptanceValue: canonical.acceptanceValue,
      fetchedAt: new Date().toISOString(),
    };
    const sourcePatch = {
      deliveryAddress: canonical.deliveryAddress,
      salesName: canonical.salesperson,
      salesPhone: canonical.salesMobile,
      acceptanceRequirement: mapping.acceptanceRequirement,
      materialOrderNo: '',
      materialRows,
      erpSource,
    };
    const columnPatch = {
      title: canonical.projectName || canonical.customerName || docNo,
      ...(mapping.needConstruction !== null ? { needConstruction: mapping.needConstruction } : {}),
      ...(mapping.debugMode !== null ? { debugMode: mapping.debugMode } : {}),
    };
    const existing = await this.db
      .select({ id: contract.id, status: contract.status, deliverySource: contract.deliverySource })
      .from(contract)
      .where(and(eq(contract.docNo, docNo), eq(contract.docType, 'sales_contract')))
      .limit(1);
    const updateExisting = async (row: { id: string; status: string; deliverySource: unknown }) => {
      const current = readContractDeliverySource(row.deliverySource);
      if (current.erpSource && current.erpSource.recordId !== recordId)
        throw new ConflictException('本地合同已关联其他ERP记录，请先核实合同归属');
      await this.db.update(contract).set({
        ...columnPatch,
        ...(row.status === 'draft' ? { status: 'effective' } : {}),
        deliverySource: readContractDeliverySource({ ...current, ...sourcePatch }),
        updatedAt: new Date(),
      }).where(eq(contract.id, row.id));
      return { contractId: row.id, created: false };
    };
    if (existing.length) return updateExisting(existing[0]);
    const inserted = await this.db
      .insert(contract)
      .values({
        docNo,
        docType: 'sales_contract',
        ...columnPatch,
        status: 'effective',
        remark: 'ERP合同选择时自动同步',
        deliverySource: readContractDeliverySource({
          ...sourcePatch,
        }),
      })
      .onConflictDoNothing()
      .returning({ id: contract.id });
    if (inserted.length) return { contractId: inserted[0].id, created: true };
    const [retry] = await this.db.select({ id: contract.id, status: contract.status, deliverySource: contract.deliverySource })
      .from(contract).where(and(eq(contract.docNo, docNo), eq(contract.docType, 'sales_contract'))).limit(1);
    if (!retry) throw new ConflictException('合同号已被其他记录占用，请核实后重新选择');
    return updateExisting(retry);
  }

  /**
   * 读取金蝶销售合同「合同明细」分录（FCRMContractEntry）：
   * 产品类型 FRowType、物料编码/名称/规格 FMaterialId.FNumber/FName/FSpecification、销售数量 FQty。
   */
  async queryContractEntries(recordId: string): Promise<ErpContractMaterialRow[]> {
    const id = recordId.replace(/'/g, "''");
    const rows = await this.k3Call<unknown[][]>('Kingdee.BOS.WebApi.ServicesStub.DynamicFormService.ExecuteBillQuery.common.kdsvc', {
      data: JSON.stringify({
        FormId: CONTRACT_K3CLOUD_SOURCE.formId,
        FieldKeys: 'FID,FRowType,FMaterialId.FNumber,FMaterialId.FName,FMaterialId.FSpecification,FQty',
        FilterString: `FID='${id}'`,
        Limit: 5000,
      }),
    });
    if (!Array.isArray(rows) || rows.some(row => !Array.isArray(row)))
      throw new BadGatewayException('金蝶 ERP 合同明细查询失败，请稍后重试');
    return rows.map(row => {
      const rawType = String(row[1] ?? '').trim();
      const code = String(row[2] ?? '').trim();
      const name = String(row[3] ?? '').trim();
      const quantity = Number(row[5]);
      return {
        productType: CONTRACT_ROW_TYPE_LABELS[rawType] ?? rawType,
        serviceMaterialCode: code,
        materialList: name || code || '—',
        specification: String(row[4] ?? '').trim(),
        quantity: Number.isFinite(quantity) ? quantity : 0,
      };
    });
  }

  /** 金蝶会话 Cookie（LoginByAppSecret 登录后保持，失效自动重登）。 */
  private k3Cookie = '';
  private k3LoginUser = '';

  private async k3Login(): Promise<string> {
    const base = process.env.ERP_K3CLOUD_URL || '';
    const acctID = process.env.ERP_K3CLOUD_ACCT_ID || '';
    const username = process.env.ERP_K3CLOUD_USERNAME || '';
    const appId = process.env.ERP_K3CLOUD_APP_ID || '';
    const appSecret = process.env.ERP_K3CLOUD_APP_SECRET || '';
    if (!base || !acctID || !username || !appId || !appSecret) {
      throw new BadGatewayException('金蝶 ERP 连接尚未配置（ERP_K3CLOUD_*），请联系管理员');
    }
    const response = await fetch(base + 'Kingdee.BOS.WebApi.ServicesStub.AuthService.LoginByAppSecret.common.kdsvc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acctID, username, appId, appSecret, lcid: 2052 }),
      signal: AbortSignal.timeout(10000),
    });
    const setCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
    const cookie = setCookies.map((item) => item.split(';')[0]).join('; ');
    const payload = await response.json().catch(() => null) as { LoginResultType?: number; Message?: string | null } | null;
    if (!payload || payload.LoginResultType !== 1) {
      throw new BadGatewayException('金蝶 ERP 登录失败：' + (payload?.Message || 'HTTP ' + response.status));
    }
    this.k3Cookie = cookie;
    this.k3LoginUser = username;
    return cookie;
  }

  /** 金蝶 WebAPI 调用：会话失效（响应非 JSON/错误页）自动重登一次。 */
  private async k3Call<T>(api: string, data: unknown, retry = true): Promise<T> {
    if (!this.k3Cookie || this.k3LoginUser !== (process.env.ERP_K3CLOUD_USERNAME || '')) {
      await this.k3Login();
    }
    const base = process.env.ERP_K3CLOUD_URL || '';
    const cacheKey = api + '|' + JSON.stringify(data);
    const cached = this.k3QueryCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) return cached.value as T;
    const response = await fetch(base + api, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: this.k3Cookie },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(15000),
    });
    const text = await response.text();
    let payload: unknown;
    try {
      payload = JSON.parse(text);
    } catch {
      if (retry) {
        this.k3Cookie = '';
        return this.k3Call<T>(api, data, false);
      }
      throw new BadGatewayException('金蝶 ERP 接口响应异常');
    }
    if (response.ok && payload !== null && typeof payload === 'object') {
      if (this.k3QueryCache.size >= 500) this.k3QueryCache.clear();
      this.k3QueryCache.set(cacheKey, { expires: Date.now() + K3_QUERY_CACHE_TTL, value: payload });
    }
    return payload as T;
  }

  /**
   * 金蝶取销售合同列表（2026-12-15 用户指定数据源变更）。
   * CRM_Contract 单据编号 FBillNo 以 AKE 开头；返回全部状态，由前端按 approvalStatus 提示非「通过」合同。
   * 工程项目名 F_ora_Assistant3 存辅助资料条目内码，批量到 BOS_ASSISTANTDATA_DETAIL 反查 FDATAVALUE。
   * keyword：AKE 开头按合同号前缀查，否则按项目名（辅助资料）反查内码集合过滤。
   */
  private async queryLedger(keyword: string, page: number, pageSize: number, exactContractNo: boolean): Promise<LedgerQueryResult> {
    const keywordTrimmed = keyword.trim();
    const filters: string[] = [
      `FBillNo like '${CONTRACT_K3CLOUD_SOURCE.docNoPrefix}%'`,
    ];
    if (exactContractNo) {
      if (!/^AKE./i.test(keywordTrimmed) || keywordTrimmed.length > 200) return { items: [], total: 0 };
      filters.push("FBillNo='" + keywordTrimmed.toUpperCase().replace(/'/g, "''") + "'");
    } else if (keywordTrimmed) {
      const escaped = keywordTrimmed.replace(/'/g, "''");
      if (/^ake/i.test(keywordTrimmed)) {
        filters.push(`FBillNo like '${escaped}%'`);
      } else if (/^[a-z0-9-]+$/i.test(keywordTrimmed) && /\d/.test(keywordTrimmed)) {
        const projectIds = await this.lookupProjectIdsByName(keywordTrimmed);
        const clauses = [`FBillNo like '%${escaped}%'`];
        if (projectIds.length) clauses.push(`F_ora_Assistant3 in (${projectIds.map((id) => `'${id}'`).join(',')})`);
        filters.push('(' + clauses.join(' or ') + ')');
      } else {
        const projectIds = await this.lookupProjectIdsByName(keywordTrimmed);
        if (!projectIds.length) return { items: [], total: 0 };
        filters.push(`F_ora_Assistant3 in (${projectIds.map((id) => `'${id}'`).join(',')})`);
      }
    }
    const rows = await this.k3Call<unknown[][]>('Kingdee.BOS.WebApi.ServicesStub.DynamicFormService.ExecuteBillQuery.common.kdsvc', {
      data: JSON.stringify({
        FormId: CONTRACT_K3CLOUD_SOURCE.formId,
        FieldKeys: 'FID,FBillNo,F_ora_Assistant3,FDocumentStatus,FSalerId,FCustId,F_QWZE_Combo_8ls,F_QWZE_Combo_izf,F_QWZE_Combo_fmu,F_ora_Remarks1',
        FilterString: filters.join(' and '),
        TopRowCount: page * pageSize + 1,
        Limit: pageSize + 1,
        StartRow: (page - 1) * pageSize,
      }),
    });
    if (!Array.isArray(rows) || rows.some(row => !Array.isArray(row)))
      throw new BadGatewayException('金蝶 ERP 合同查询失败，请稍后重试');
    const contractRows = rows.slice(0, pageSize);
    const items = await this.toLedgerRows(contractRows);
    const fetched = (page - 1) * pageSize + items.length;
    const total = fetched + (rows.length > pageSize ? 1 : 0);
    return { items, total };
  }

  /** 金蝶行 [FID,FBillNo,assistantId,status,salerId,custId] → 台账行；项目名/销售员/客户名批量反查。 */
  private async toLedgerRows(contractRows: unknown[][]): Promise<LedgerContractRow[]> {
    const assistantIds = [...new Set(contractRows.map((row) => String(row[2] ?? '').trim()).filter(Boolean))];
    const salerIds = [...new Set(contractRows.map((row) => String(row[4] ?? '').trim()).filter(Boolean))];
    const custIds = [...new Set(contractRows.map((row) => String(row[5] ?? '').trim()).filter(Boolean))];
    const projectNameById = assistantIds.length ? await this.lookupProjectNames(assistantIds) : new Map<string, string>();
    // 内码过滤键每表不同：BD_Saler 用 FID，BD_Customer 用 FCUSTID（FSALERID/其他变体均 500）
    const salerInfoById = salerIds.length ? await this.lookupSalerInfos(salerIds) : new Map<string, SalerInfo>();
    const custNameById = custIds.length ? await this.lookupBdNames('BD_Customer', 'FCUSTID', custIds) : new Map<string, string>();
    return contractRows.map((row) => ({
      id: String(row[0] ?? ''),
      crmContractNo: String(row[1] ?? '').trim(),
      projectName: projectNameById.get(String(row[2] ?? '').trim()) || '',
      customerName: custNameById.get(String(row[5] ?? '').trim()) || '',
      salesperson: salerInfoById.get(String(row[4] ?? '').trim())?.name || '',
      salesMobile: salerInfoById.get(String(row[4] ?? '').trim())?.mobile || '',
      contractType: '',
      contractStatus: String(row[3] ?? ''),
      constructionValue: String(row[6] ?? '').trim(),
      debuggingValue: String(row[7] ?? '').trim(),
      acceptanceValue: String(row[8] ?? '').trim(),
      deliveryAddress: String(row[9] ?? '').trim(),
    }));
  }

  /** 金蝶基础资料内码 → 显示名（BD_Saler/BD_Customer 等通用批量反查，100 个一批）。 */
  private async lookupBdNames(formId: string, idKey: string, ids: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const filter = chunk.map((id) => `${idKey}='${id}'`).join(' or ');
      const rows = await this.k3Call<unknown[][]>('Kingdee.BOS.WebApi.ServicesStub.DynamicFormService.ExecuteBillQuery.common.kdsvc', {
        data: JSON.stringify({
          FormId: formId,
          FieldKeys: `${idKey},FName`,
          FilterString: filter,
          TopRowCount: chunk.length,
        }),
      });
      for (const row of Array.isArray(rows) ? rows : []) {
        result.set(String(row[0] ?? ''), String(row[1] ?? '').trim());
      }
    }
    return result;
  }

  /** 销售员内码 → {姓名, 员工编码, 移动电话}；电话经 DB_Person 按员工编码反查。 */
  private async lookupSalerInfos(salerIds: string[]): Promise<Map<string, SalerInfo>> {
    const result = new Map<string, SalerInfo>();
    const filter = salerIds.map((id) => `FID='${id}'`).join(' or ');
    const rows = await this.k3Call<unknown[][]>('Kingdee.BOS.WebApi.ServicesStub.DynamicFormService.ExecuteBillQuery.common.kdsvc', {
      data: JSON.stringify({
        FormId: 'BD_Saler',
        FieldKeys: 'FID,FName,FEmpNumber',
        FilterString: filter,
        TopRowCount: salerIds.length,
      }),
    });
    if (!Array.isArray(rows) || rows.some((row) => !Array.isArray(row))) return result;
    const empNumbers = [...new Set(rows.map((row) => String(row[2] ?? '').trim()).filter(Boolean))];
    const mobileByNumber = empNumbers.length ? await this.lookupPersonMobiles(empNumbers) : new Map<string, string>();
    for (const row of rows) {
      const salerId = String(row[0] ?? '').trim();
      const empNumber = String(row[2] ?? '').trim();
      result.set(salerId, {
        name: String(row[1] ?? '').trim(),
        empNumber,
        mobile: mobileByNumber.get(empNumber) || '',
      });
    }
    return result;
  }

  /** 人员编码集合 → 移动电话（DB_Person，100 个一批）。 */
  private async lookupPersonMobiles(empNumbers: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    for (let i = 0; i < empNumbers.length; i += 100) {
      const chunk = empNumbers.slice(i, i + 100);
      const filter = chunk.map((number) => `FNumber='${number}'`).join(' or ');
      const rows = await this.k3Call<unknown[][]>('Kingdee.BOS.WebApi.ServicesStub.DynamicFormService.ExecuteBillQuery.common.kdsvc', {
        data: JSON.stringify({
          FormId: 'DB_Person',
          FieldKeys: 'FNumber,FMobile',
          FilterString: filter,
          TopRowCount: chunk.length,
        }),
      });
      for (const row of Array.isArray(rows) ? rows : []) {
        const number = String(row[0] ?? '').trim();
        const mobile = String(row[1] ?? '').trim();
        if (number && mobile) result.set(number, mobile);
      }
    }
    return result;
  }

  /** 辅助资料条目内码 → 项目显示名（FDATAVALUE），分批（in 条件 100 个一批）。 */
  private async lookupProjectNames(ids: string[]): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      const filter = chunk.map((id) => `FEntryID='${id}'`).join(' or ');
      const rows = await this.k3Call<unknown[][]>('Kingdee.BOS.WebApi.ServicesStub.DynamicFormService.ExecuteBillQuery.common.kdsvc', {
        data: JSON.stringify({
          FormId: CONTRACT_K3CLOUD_SOURCE.assistantFormId,
          FieldKeys: 'FEntryID,FDATAVALUE',
          FilterString: filter,
          TopRowCount: chunk.length,
        }),
      });
      for (const row of Array.isArray(rows) ? rows : []) {
        result.set(String(row[0] ?? ''), String(row[1] ?? '').trim());
      }
    }
    return result;
  }

  /** 按项目名关键字反查辅助资料条目内码集合（用于合同过滤）。 */
  private async lookupProjectIdsByName(keyword: string): Promise<string[]> {
    const escaped = keyword.replace(/'/g, "''");
    const rows = await this.k3Call<unknown[][]>('Kingdee.BOS.WebApi.ServicesStub.DynamicFormService.ExecuteBillQuery.common.kdsvc', {
      data: JSON.stringify({
        FormId: CONTRACT_K3CLOUD_SOURCE.assistantFormId,
        FieldKeys: 'FEntryID',
        FilterString: `FDATAVALUE like '%${escaped}%'`,
        TopRowCount: 500,
      }),
    });
    return (Array.isArray(rows) ? rows : []).map((row) => String(row[0] ?? '')).filter(Boolean);
  }
}
