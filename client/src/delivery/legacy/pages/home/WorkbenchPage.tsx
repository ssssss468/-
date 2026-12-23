import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, ClipboardList } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';

import { getWorkbenchStats } from '@client/src/delivery/legacy/api/ticket';
import {
  TicketStatusBadge,
  TicketTypeBadge,
} from '@client/src/delivery/legacy/components/ticket/badges';
import { Alert, AlertDescription, AlertTitle } from '@client/src/delivery/legacy/components/ui/alert';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Card } from '@client/src/delivery/legacy/components/ui/card';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { formatDateTime } from '@client/src/delivery/legacy/utils/format';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import type { TicketItem, WorkbenchStats } from '@shared/delivery-source/api.interface';

interface StatCardConfig {
  key: string;
  label: string;
  hint?: string;
  to?: string;
  format: (stats: WorkbenchStats) => string;
}

const formatPercent = (value: number | null | undefined): string => {
  const safeValue = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return `${safeValue.toFixed(1)}%`;
};

const STAT_CARDS: StatCardConfig[] = [
  {
    key: 'surveyPending',
    label: '勘察待办',
    to: '/delivery/tickets?ticketType=survey',
    format: (stats) => String(stats.surveyPending ?? 0),
  },
  {
    key: 'deliveryPending',
    label: '交付待办',
    to: '/delivery/tickets?ticketType=delivery',
    format: (stats) => String(stats.deliveryPending ?? 0),
  },
  {
    key: 'aftersalesPending',
    label: '售后待办',
    to: '/delivery/tickets?ticketType=aftersales',
    format: (stats) => String(stats.aftersalesPending ?? 0),
  },
  {
    key: 'inProgress',
    label: '进行中',
    to: '/delivery/tickets?status=in_progress',
    format: (stats) => String(stats.inProgress ?? 0),
  },
  {
    key: 'pendingFollowUp',
    label: '待回访',
    to: '/delivery/tickets?status=pending_follow_up',
    format: (stats) => String(stats.pendingFollowUp ?? 0),
  },
  {
    key: 'closedThisMonth',
    label: '本月闭环',
    to: '/delivery/tickets?status=closed',
    format: (stats) => String(stats.closedThisMonth ?? 0),
  },
  {
    key: 'directRate',
    label: '直销率',
    hint: '本月直销工单占比',
    format: (stats) => formatPercent(stats.directRate),
  },
  {
    key: 'responseOvertimeRate',
    label: '响应超时率',
    hint: '首次响应超时占比',
    format: (stats) => formatPercent(stats.responseOvertimeRate),
  },
];

const StatCardContent = ({ config, stats }: { config: StatCardConfig; stats: WorkbenchStats }) => (
  <>
    <p className="text-sm text-muted-foreground">{config.label}</p>
    <p className="mt-2 text-2xl font-semibold tabular-nums">{config.format(stats)}</p>
    <p className="mt-1 text-xs text-muted-foreground">
      {config.hint ?? (config.to ? '点击查看列表' : '')}
    </p>
  </>
);

const StatSkeleton = () => (
  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
    {Array.from({ length: 8 }).map((_, index) => (
      <Card key={index} className="space-y-3 p-5">
        <Skeleton className="h-4 w-16" />
        <Skeleton className="h-7 w-12" />
        <Skeleton className="h-3 w-24" />
      </Card>
    ))}
  </div>
);

const RecentTicketRow = ({ ticket }: { ticket: TicketItem }) => (
  <div className="flex items-center gap-4 px-5 py-3">
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          to={`/delivery/tickets/${ticket.id}`}
          className="truncate text-sm font-medium hover:text-primary"
        >
          {ticket.title}
        </Link>
        <TicketTypeBadge type={ticket.ticketType} />
        <TicketStatusBadge status={ticket.status} ticketType={ticket.ticketType} currentNode={ticket.currentNode} displayStatus={ticket.displayStatus} />
      </div>
      <p className="mt-1 truncate text-xs text-muted-foreground">
        {ticket.ticketNo}
        {ticket.customerName ? ` · ${ticket.customerName}` : ''}
        {ticket.handlerStaffName ? ` · 处理人 ${ticket.handlerStaffName}` : ''}
      </p>
    </div>
    <span className="shrink-0 text-xs text-muted-foreground">
      {formatDateTime(ticket.createdAt)}
    </span>
  </div>
);

const RecentTicketsSkeleton = () => (
  <div className="divide-y">
    {Array.from({ length: 5 }).map((_, index) => (
      <div key={index} className="flex items-center gap-4 px-5 py-3">
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="h-3 w-1/4" />
        </div>
        <Skeleton className="h-3 w-20" />
      </div>
    ))}
  </div>
);

const WorkbenchPage = () => {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['workbench-stats'],
    queryFn: getWorkbenchStats,
    retry: false,
  });

  const recentTickets = useMemo(
    () => (data?.recentTickets ?? []).slice(0, 5),
    [data],
  );

  return (
    <div className="mx-auto max-w-5xl p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">工作台</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            勘察 / 交付 / 售后三类工单概览与超时预警
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void refetch();
          }}
          disabled={isFetching}
        >
          刷新数据
        </Button>
      </div>

      {isError ? (
        <div className="mt-6 space-y-3">
          <Alert variant="destructive">
            <AlertTriangle className="size-4" />
            <AlertTitle>工作台数据加载失败</AlertTitle>
            <AlertDescription>
              {getErrorMessage(error, '暂时无法获取统计数据，请稍后重试')}
            </AlertDescription>
          </Alert>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void refetch();
            }}
          >
            重试
          </Button>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <section data-ai-section-type="card-stat">
            {isLoading || !data ? (
              <StatSkeleton />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {STAT_CARDS.map((config) =>
                  config.to ? (
                    <Link key={config.key} to={config.to} className="block">
                      <Card className="h-full p-5 transition-colors hover:border-primary/50">
                        <StatCardContent config={config} stats={data} />
                      </Card>
                    </Link>
                  ) : (
                    <Card key={config.key} className="h-full p-5">
                      <StatCardContent config={config} stats={data} />
                    </Card>
                  ),
                )}
              </div>
            )}
          </section>

          <section>
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3">
                <div className="flex items-center gap-2">
                  <ClipboardList className="size-4 text-muted-foreground" />
                  <h2 className="text-sm font-semibold">最近工单</h2>
                </div>
                <Link
                  to="/delivery/tickets"
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-primary"
                >
                  查看全部
                  <ArrowRight className="size-3" />
                </Link>
              </div>
              {isLoading ? (
                <RecentTicketsSkeleton />
              ) : recentTickets.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-muted-foreground">
                  暂无工单数据
                </p>
              ) : (
                <div className="divide-y">
                  {recentTickets.map((ticket) => (
                    <RecentTicketRow key={ticket.id} ticket={ticket} />
                  ))}
                </div>
              )}
            </Card>
          </section>
        </div>
      )}
    </div>
  );
};

export default WorkbenchPage;
