const contractApp = 'https://m9odojouw5.feishuapp.com/app/app_17fsgyg2pwy';
const plmpStockOut = 'https://plmp.yidianting.xin/product-lifecycle/background/product/index.html#/external/stock-out?deliveryOrderNo=';

export function contractDetailUrl(contractNo: string): string {
  return contractApp + '/contract-detail?contractNo=' + encodeURIComponent(contractNo);
}

export function plmpOutboundUrl(outboundNo: string): string {
  return plmpStockOut + encodeURIComponent(outboundNo.trim());
}

interface SalesOutbound {
  contractNo?: unknown;
  outboundOrderNo?: unknown;
  taxIncludedAmount?: unknown;
}

export async function loadContractOutbounds(contractNo: string, signal?: AbortSignal): Promise<string[]> {
  const url = contractApp + '/api/contracts/sales-outbound/' + encodeURIComponent(contractNo);
  const response = await fetch(url, {
    signal, credentials: 'include', redirect: 'manual', headers: { Accept: 'application/json' },
  });
  if (response.type === 'opaqueredirect' || response.status === 401 || response.headers.has('x-login-url')) {
    throw new Error('请先登录合同管理系统，再重试');
  }
  if (response.status === 403) throw new Error('当前账号没有该合同的出库记录查看权限');
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('暂时无法从合同管理系统读取出库记录');
  }
  const body: unknown = await response.json();
  const envelope = body as { data?: unknown; code?: number } | null;
  if (envelope?.code && envelope.code !== 200) throw new Error('合同管理系统未返回出库记录，请检查登录及查看权限');
  const rows = Array.isArray(body) ? body : envelope?.data;
  if (!Array.isArray(rows)) throw new Error('合同管理系统返回的出库记录格式有误');
  const numbers = new Set<string>();
  for (const row of rows as (SalesOutbound | null)[]) {
    if (row?.contractNo !== contractNo || typeof row.outboundOrderNo !== 'string') continue;
    const number = row.outboundOrderNo.trim();
    if (!number || /^XSTH/i.test(number) || Number(row.taxIncludedAmount ?? 0) < 0) continue;
    numbers.add(number);
  }
  return [...numbers];
}
