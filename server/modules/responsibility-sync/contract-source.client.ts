import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { ContractChangePage, ContractDocumentChange, ContractOutboundChange } from '@shared/api.interface';

@Injectable()
export class ContractSourceClient {
  private async get<T>(route: string, params: Record<string, string>): Promise<T> {
    const origin = process.env.RESPONSIBILITY_SOURCE_ORIGIN || '';
    if (origin !== 'https://m9odojouw5.feishuapp.com/app/app_17fsgyg2pwy')
      throw new ServiceUnavailableException('合同责任来源地址尚未配置');
    const key = process.env.RESPONSIBILITY_SOURCE_API_KEY;
    if (!key) throw new ServiceUnavailableException('缺少合同责任只读凭证');
    const url = new URL(`${origin}/openapi/v1/service-responsibility/${route}`);
    Object.entries(params).forEach(([name, value]) => url.searchParams.set(name, value));
    const response = await fetch(url, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(30000), redirect: 'error' });
    if (!response.ok) throw new Error(`合同只读接口失败 HTTP ${response.status}`);
    const body: unknown = await response.json();
    // Gateway wraps controller results in data, whereas local runtime returns them directly.
    const envelope = body as { code?: number; data?: unknown };
    if (typeof envelope.code === 'number' && envelope.code !== 0 && envelope.code !== 200)
      throw new Error('合同只读接口返回业务错误');
    return (envelope.data ?? body) as T;
  }
  documents(since: string, until: string, cursor: string): Promise<ContractChangePage<ContractDocumentChange>> {
    return this.get('documents', { since, until, cursor, limit: '100' });
  }
  outbounds(since: string, until: string, cursor: string): Promise<ContractChangePage<ContractOutboundChange>> {
    return this.get('outbounds', { since, until, cursor, limit: '100' });
  }
  async signedDocument(contractNo: string, path: string): Promise<string> {
    const result = await this.get<{ url: string }>('document-url', { contractNo, path });
    if (typeof result.url !== 'string' || !result.url.startsWith('https://')) throw new Error('PDF签名链接不可用');
    return result.url;
  }
}
