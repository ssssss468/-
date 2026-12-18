import { Tabs, TabsList, TabsTrigger, TabsContent } from '@client/src/delivery/legacy/components/ui/tabs';
import { ArrowLeft } from 'lucide-react';
import { DELIVERY_NODE_LABELS } from '@shared/delivery-source/api.interface';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { readTicketError } from '@client/src/delivery/legacy/api/ticket';
import {
  TicketPriorityBadge,
  TicketStatusBadge,
  TicketTypeBadge,
} from '@client/src/delivery/legacy/components/ticket/badges';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Card, CardContent, CardHeader } from '@client/src/delivery/legacy/components/ui/card';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { formatDateTime } from '@client/src/delivery/legacy/pages/tickets/format';
import TicketActionBar from './TicketActionBar';
import { TicketInfoCards } from './TicketInfoCards';
import { TicketTimeline } from './TicketTimeline';
import { useTicketDetail } from './useTicketDetail';
import DeliveryFieldsPanel from './DeliveryFieldsPanel';
import TicketInfoEditor from './TicketInfoEditor';
import SubsystemAssociationPanel from '../../components/SubsystemAssociationPanel';

const DetailSkeleton = () => (
  <div className="mt-4 grid gap-6">
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-5 w-16" />
        <Skeleton className="h-5 w-16" />
      </div>
      <Skeleton className="h-7 w-1/2" />
      <Skeleton className="h-4 w-1/3" />
    </div>
    {Array.from({ length: 3 }).map((_item: unknown, cardIndex: number) => (
      <Card key={cardIndex}>
        <CardHeader className="p-5 pb-3">
          <Skeleton className="h-5 w-24" />
        </CardHeader>
        <CardContent className="p-5 pt-0">
          <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_row: unknown, rowIndex: number) => (
              <div key={rowIndex} className="flex items-center gap-3">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-32" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    ))}
  </div>
);

const TicketDetailPage = ({ mobileBackTo }: { mobileBackTo?: string } = {}) => {
  const { id } = useParams();
  const [, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState('info');
  const { data: ticket, isLoading, isError, error, refetch } = useTicketDetail(id);

  return (
    <div className="ticket-detail mx-auto w-full max-w-6xl px-5 py-6 sm:px-8 sm:py-8">
      <Link
        to={mobileBackTo || (ticket ? `/delivery/tickets/${ticket.ticketType}` : '/delivery/tickets')}
        className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" />
        {mobileBackTo ? '返回我的工单' : '返回工单列表'}
      </Link>

      {!id ? (
        <p className="mt-8 text-sm text-muted-foreground">工单不存在或已被删除</p>
      ) : isLoading ? (
        <DetailSkeleton />
      ) : isError ? (
        <div className="mt-8 rounded-xl border p-10 text-center">
          <p className="text-sm text-muted-foreground">
            {readTicketError(error, '工单加载失败，请稍后重试')}
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => void refetch()}>
            重试
          </Button>
        </div>
      ) : !ticket ? (
        <p className="mt-8 text-sm text-muted-foreground">工单不存在或已被删除</p>
      ) : (
        <>
          <header className="mb-6 mt-5 flex flex-wrap items-start justify-between gap-5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <TicketTypeBadge type={ticket.ticketType} />
                <TicketStatusBadge
                  status={ticket.status}
                  ticketType={ticket.ticketType}
                  currentNode={ticket.currentNode}
                />
                {ticket.ticketType !== 'delivery' ? (
                  <TicketPriorityBadge priority={ticket.priority} />
                ) : null}
              </div>
              <h1 className="mt-3 max-w-3xl break-words text-xl font-semibold leading-snug tracking-tight sm:text-2xl">
                {ticket.title}
              </h1>
              <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
                <div className="flex gap-2">
                  <dt>工单号</dt>
                  <dd className="tabular-nums text-foreground/80">{ticket.ticketNo}</dd>
                </div>
                {ticket.currentNode ? (
                  <div className="flex gap-2">
                    <dt>当前节点</dt>
                    <dd className="text-foreground/80">
                      {DELIVERY_NODE_LABELS[ticket.currentNode]}
                    </dd>
                  </div>
                ) : null}
                <div className="flex gap-2">
                  <dt>创建时间</dt>
                  <dd className="tabular-nums">{formatDateTime(ticket.createdAt)}</dd>
                </div>
                {ticket.closedAt ? (
                  <div className="flex gap-2">
                    <dt>闭环时间</dt>
                    <dd className="tabular-nums">{formatDateTime(ticket.closedAt)}</dd>
                  </div>
                ) : null}
              </dl>
            </div>
            <div className="flex flex-wrap gap-2">
              {ticket.ticketType === 'delivery' && <Button variant="outline" onClick={() => { setTab('info'); setSearchParams(previous => { const next = new URLSearchParams(previous); next.set('edit', '1'); return next; }); }}>编辑工单</Button>}
              <TicketActionBar ticket={ticket} />
            </div>
          </header>

          {ticket.status==='pending_project'&&<div className="mb-4 rounded border p-4">
            <p>{ticket.dispatchMode === 'none'
              ? '待指定人员关联合同与项目，完成后自动回填工单并启动执行节点。'
              : '需调试工单待关联项目、运营方/管理方及调试前关联正式子系统。'}</p>
            <Link className="text-primary" to={'/delivery/associate/'+ticket.id}>去关联</Link>
          </div>}
          <Tabs value={tab} onValueChange={setTab} className="gap-5">
            <TabsList
              aria-label="工单详情"
              className="h-auto w-full justify-start gap-5 overflow-x-auto rounded-none border-b bg-transparent p-0"
            >
              {(
                [
                  ['info', '工单信息'],
                  ['execution', '工单轨迹与进度'],
                  ['operations', '操作日志'],
                ] as const
              ).map(([value, label]) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="h-11 flex-none rounded-none border-0 border-b-2 border-transparent bg-transparent px-1 text-muted-foreground shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none"
                >
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="info" forceMount>
              {ticket.ticketType === 'delivery' ? (
                <div className="space-y-4">
                  <DeliveryFieldsPanel ticket={ticket} />
                  <SubsystemAssociationPanel ticketId={ticket.id} readOnly />
                </div>
              ) : (
                <div className="space-y-4">
                  <TicketInfoEditor ticket={ticket} />
                  <TicketInfoCards ticket={ticket} />
                </div>
              )}
            </TabsContent>
            <TabsContent value="execution" className="space-y-5">
              <TicketTimeline ticket={ticket} />
            </TabsContent>
            <TabsContent value="operations">
              <TicketTimeline ticket={ticket} view="operations" />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
};

export default TicketDetailPage;
