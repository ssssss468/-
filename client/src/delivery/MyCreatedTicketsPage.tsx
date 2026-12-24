import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { ArrowRight, ChevronLeft, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { DeliveryNode, MyCreatedTicketsResponse, TicketItem, TicketNodeCounts } from '@shared/delivery-source/api.interface';
import { visibleDeliveryNodeStatuses } from '@shared/delivery-source/node-status';
import { TicketStatusBadge, TicketTypeBadge } from './legacy/components/ticket/badges';
import { formatDateTime } from './legacy/pages/tickets/format';
import { getErrorMessage } from './legacy/utils/api-error';
import './legacy/pages/m/mobile.css';

interface CreatedTicketList {
  items: TicketItem[];
  total: number;
  nodeCounts: TicketNodeCounts | null;
}

const NODE_TABS: { value: DeliveryNode; label: string }[] = [
  { value: 'construction', label: '施工' },
  { value: 'debugging', label: '调试' },
  { value: 'acceptance', label: '验收' },
];

const nodeStatusTone = (code?: string): string => {
  if (code === 'completed') return 'bg-emerald-100 text-emerald-700';
  if (code === 'in_progress') return 'bg-blue-100 text-blue-700';
  if (code === 'skipped' || code === 'cancelled') return 'bg-slate-200 text-slate-600';
  if (code?.startsWith('pending')) return 'bg-amber-100 text-amber-800';
  return 'bg-slate-100 text-slate-600';
};

const fetchAllCreatedTickets = async (): Promise<CreatedTicketList> => {
  const merged = new Map<string, TicketItem>();
  let total = 0;
  let nodeCounts: TicketNodeCounts | null = null;
  for (let page = 1; page <= 20; page += 1) {
    const response = await http.get<MyCreatedTicketsResponse>('/api/delivery-migrated/tickets/mine', {
      params: { page, pageSize: 100 },
    });
    if (response.status === 403) throw new Error('当前账号无权查看我创建的工单');
    const data = response.data;
    total = data.total;
    if (data.nodeCounts) nodeCounts = data.nodeCounts;
    data.items.forEach((item: TicketItem) => {
      if (!merged.has(item.id)) merged.set(item.id, item);
    });
    if (merged.size >= total || data.items.length === 0) break;
  }
  return { items: Array.from(merged.values()), total, nodeCounts };
};

function TicketCard({ ticket }: { ticket: TicketItem }) {
  const nodeStatuses = ticket.ticketType === 'delivery' && ticket.status !== 'cancelled'
    ? visibleDeliveryNodeStatuses(ticket.nodeStatuses ?? [])
    : [];
  const showStatusBadge = nodeStatuses.length === 0;
  return (
    <Link
      to={`/delivery/m/mine/${ticket.id}`}
      aria-label={`查看工单 ${ticket.ticketNo} 详情`}
      className="block rounded-2xl border border-border bg-background p-4 text-foreground shadow-sm transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-xs text-muted-foreground">{ticket.ticketNo}</span>
        {showStatusBadge && (
          <TicketStatusBadge
            status={ticket.status}
            ticketType={ticket.ticketType}
            currentNode={ticket.currentNode}
            displayStatus={ticket.displayStatus}
          />
        )}
      </div>
      <h2 className="mt-2 break-words text-base font-semibold leading-snug">
        {ticket.title || ticket.projectName || ticket.customerName || '未命名工单'}
      </h2>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <TicketTypeBadge type={ticket.ticketType} />
        <span className="text-xs text-muted-foreground">
          {ticket.projectName || ticket.customerName || '未关联项目'}
        </span>
      </div>
      {nodeStatuses.length > 0 && (
        <div aria-label={`${ticket.ticketNo} 节点状态`} className="mt-3 flex flex-wrap gap-2">
          {nodeStatuses.map(status => (
            <span
              key={status.node}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${nodeStatusTone(status.statusCode)}`}
            >
              <span>{status.label}</span>
              <span aria-hidden>·</span>
              <span>{status.statusLabel}</span>
            </span>
          ))}
        </div>
      )}
      {ticket.serviceAddress && (
        <p className="mt-2 break-words text-sm text-muted-foreground">{ticket.serviceAddress}</p>
      )}
      {ticket.contractNo && (
        <p className="mt-1 break-words text-xs text-muted-foreground">销售合同：{ticket.contractNo}</p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
        <span>创建于 {formatDateTime(ticket.createdAt)}</span>
        <span className="inline-flex items-center gap-1 text-sm font-medium text-primary">
          查看详情 <ArrowRight className="size-4" aria-hidden />
        </span>
      </div>
    </Link>
  );
}

export default function MyCreatedTicketsPage() {
  const [refreshing, setRefreshing] = useState(false);
  const [contractKeyword, setContractKeyword] = useState('');
  const [addressKeyword, setAddressKeyword] = useState('');
  const query = useQuery<CreatedTicketList>({
    queryKey: ['my-created-tickets'],
    queryFn: fetchAllCreatedTickets,
    retry: false,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });
  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const loading = query.isPending || (query.isFetching && !query.data);
  const hasSearch = contractKeyword.trim().length > 0 || addressKeyword.trim().length > 0;
  const filteredItems = useMemo<TicketItem[]>(() => {
    const contract = contractKeyword.trim().toLowerCase();
    const address = addressKeyword.trim().toLowerCase();
    if (!contract && !address) return items;
    return items.filter((ticket: TicketItem) => {
      const ticketContract = (ticket.contractNo ?? '').toLowerCase();
      const ticketAddress = (ticket.serviceAddress ?? '').toLowerCase();
      return (!contract || ticketContract.includes(contract)) &&
        (!address || ticketAddress.includes(address));
    });
  }, [items, contractKeyword, addressKeyword]);
  const itemsByNode = useMemo<Record<DeliveryNode, TicketItem[]>>(() => {
    const grouped: Record<DeliveryNode, TicketItem[]> = {
      construction: [],
      debugging: [],
      acceptance: [],
    };
    filteredItems.forEach((ticket: TicketItem) => {
      if (ticket.ticketType !== 'delivery' || ticket.status === 'cancelled') {
        grouped.construction.push(ticket);
        grouped.debugging.push(ticket);
        grouped.acceptance.push(ticket);
        return;
      }
      visibleDeliveryNodeStatuses(ticket.nodeStatuses ?? []).forEach(status => {
        grouped[status.node].push(ticket);
      });
    });
    return grouped;
  }, [filteredItems]);
  const nodeCounts = useMemo<TicketNodeCounts>(() => {
    if (!hasSearch && query.data?.nodeCounts) return query.data.nodeCounts;
    return {
      construction: itemsByNode.construction.length,
      debugging: itemsByNode.debugging.length,
      acceptance: itemsByNode.acceptance.length,
    };
  }, [hasSearch, itemsByNode, query.data?.nodeCounts]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
  };

  const clearSearch = () => {
    setContractKeyword('');
    setAddressKeyword('');
  };

  return (
    <main className="delivery-mobile mx-auto min-h-dvh max-w-xl bg-slate-50">
      <div className="px-2 pb-10 pt-6">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/delivery/m/start"
            aria-label="返回工单服务"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-primary"
          >
            <ChevronLeft size={22} aria-hidden />
          </Link>
          <h1 className="flex-1 text-xl font-semibold tracking-tight">我的工单</h1>
          {!loading && !query.isError && (
            <span role="status" className="text-sm text-muted-foreground">
              {hasSearch ? `匹配 ${filteredItems.length} / ${total} 条` : `共 ${total} 条`}
            </span>
          )}
          <Button
            variant="ghost"
            aria-label={refreshing ? '正在刷新工单' : '刷新工单'}
            title="刷新工单"
            className="min-h-11 min-w-11 shrink-0"
            disabled={refreshing}
            onClick={() => void refresh()}
          >
            <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} aria-hidden />
          </Button>
        </header>
        <p className="mt-2 text-sm text-muted-foreground">我创建的全部工单，点击卡片查看工单详情。</p>

        <section aria-label="搜索我的工单" className="mt-4 space-y-3 rounded-2xl border border-border bg-background p-4 shadow-sm">
          <label className="block space-y-1.5">
            <span className="text-xs text-muted-foreground">销售合同</span>
            <Input
              aria-label="搜索销售合同"
              placeholder="输入合同编号搜索"
              value={contractKeyword}
              onChange={event => setContractKeyword(event.target.value)}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs text-muted-foreground">服务地址</span>
            <Input
              aria-label="搜索服务地址"
              placeholder="输入服务地址关键字搜索"
              value={addressKeyword}
              onChange={event => setAddressKeyword(event.target.value)}
            />
          </label>
          {hasSearch && (
            <div className="flex justify-end">
              <Button variant="ghost" size="sm" className="text-primary" onClick={clearSearch}>
                清空搜索
              </Button>
            </div>
          )}
        </section>

        {loading && (
          <div className="mt-5 space-y-3" aria-busy="true">
            {Array.from({ length: 3 }).map((_item: unknown, index: number) => (
              <div key={index} className="rounded-2xl border bg-background p-4">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <Skeleton className="mt-3 h-5 w-2/3" />
                <Skeleton className="mt-3 h-4 w-1/2" />
                <Skeleton className="mt-2 h-4 w-2/5" />
              </div>
            ))}
          </div>
        )}

        {query.isError && (
          <div role="alert" className="mt-5 rounded-2xl border bg-background p-5 text-sm">
            <p className="text-destructive">{getErrorMessage(query.error, '读取我创建的工单失败，请重试')}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={refreshing}
              onClick={() => void refresh()}
            >
              {refreshing ? '正在重试…' : '重新加载'}
            </Button>
          </div>
        )}

        {!loading && !query.isError && items.length === 0 && (
          <div className="mt-5 rounded-2xl border bg-background px-5 py-10 text-center">
            <p className="text-base font-medium">暂无我创建的工单</p>
            <p className="mt-2 text-sm text-muted-foreground">提交工单后会显示在这里。</p>
          </div>
        )}

        {!loading && !query.isError && items.length > 0 && (
          filteredItems.length === 0 ? (
            <div className="mt-5 rounded-2xl border bg-background px-5 py-10 text-center">
              <p className="text-base font-medium">没有匹配的工单</p>
              <p className="mt-2 text-sm text-muted-foreground">请调整销售合同或服务地址搜索条件。</p>
            </div>
          ) : (
            <Tabs defaultValue="construction" className="mt-4 gap-3">
              <TabsList aria-label="按节点查看工单" className="grid w-full grid-cols-3">
                {NODE_TABS.map(tab => {
                  const count = nodeCounts[tab.value];
                  return (
                    <TabsTrigger key={tab.value} value={tab.value}>
                      {tab.label}
                      <span
                        aria-label={`${tab.label}工单 ${count} 条`}
                        className="inline-flex min-w-5 items-center justify-center rounded-full bg-slate-200 px-1.5 text-[11px] font-semibold leading-5 text-slate-700"
                      >
                        {count}
                      </span>
                    </TabsTrigger>
                  );
                })}
              </TabsList>
              {NODE_TABS.map(tab => (
                <TabsContent key={tab.value} value={tab.value} className="mt-3 space-y-3">
                  {itemsByNode[tab.value].length === 0 ? (
                    <div className="rounded-2xl border bg-background px-5 py-10 text-center">
                      <p className="text-base font-medium">暂无{tab.label}工单</p>
                      <p className="mt-2 text-sm text-muted-foreground">仅在工单需要{tab.label}时展示在这里。</p>
                    </div>
                  ) : itemsByNode[tab.value].map((ticket: TicketItem) => (
                    <TicketCard key={ticket.id} ticket={ticket} />
                  ))}
                </TabsContent>
              ))}
            </Tabs>
          )
        )}
      </div>
    </main>
  );
}
