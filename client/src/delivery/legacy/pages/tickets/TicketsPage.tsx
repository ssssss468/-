import TicketListFilters,{emptyTicketFilters,type TicketColumnFilters} from './TicketListFilters';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import {
  TICKET_TYPE_LABELS,
  type TicketListParams,
  type TicketType,
} from '@shared/delivery-source/api.interface';
import { readTicketError } from '@client/src/delivery/legacy/api/ticket';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import AftersalesCreateDialog from './AftersalesCreateDialog';
import DeliveryCreateDialog from './DeliveryCreateDialog';
import { TICKET_TYPE_STATUSES } from './format';
import { TicketTable } from './TicketTable';
import { useTicketList } from './useTickets';

const PAGE_SIZE = 10;
const SKELETON_COLUMNS = ['w-28', 'w-40', 'w-14', 'w-16', 'w-32', 'w-24', 'w-28', 'w-28'];

const TicketListSkeleton = () => (
  <div className="overflow-hidden rounded-xl border bg-card">
    <div className="flex items-center gap-4 border-b bg-muted/40 px-4 py-3">
      {SKELETON_COLUMNS.map((width: string, index: number) => (
        <Skeleton key={index} className={`h-3 ${width}`} />
      ))}
    </div>
    {Array.from({ length: 5 }).map((_item: unknown, rowIndex: number) => (
      <div key={rowIndex} className="flex items-center gap-4 border-b px-4 py-4 last:border-b-0">
        {SKELETON_COLUMNS.map((width: string, columnIndex: number) => (
          <Skeleton key={columnIndex} className={`h-4 ${width}`} />
        ))}
      </div>
    ))}
  </div>
);

const TicketsPage = ({ ticketType: activeType = 'survey' }: { ticketType?: TicketType }) => {
  const [searchParams] = useSearchParams();
  const initialStatus = activeType !== 'delivery' && TICKET_TYPE_STATUSES[activeType].some(v => v === searchParams.get('status'))
    ? searchParams.get('status')!
    : 'all';
  const initial={...emptyTicketFilters,status:initialStatus};
  const [draft,setDraft]=useState<TicketColumnFilters>(initial),[filters,setFilters]=useState<TicketColumnFilters>(initial);
  const [page,setPage]=useState(1);
  const [createType,setCreateType]=useState<TicketType|null>(null);
  const params=useMemo<TicketListParams>(()=>({ticketType:activeType,page,pageSize:PAGE_SIZE,ticketNo:filters.ticketNo.trim()||undefined,projectName:filters.projectName.trim()||undefined,projectManagerName:filters.projectManagerName.trim()||undefined,salesName:filters.salesName.trim()||undefined,contractNo:filters.contractNo.trim()||undefined,currentNode:activeType!=='delivery'&&filters.currentNode!=='all'?filters.currentNode:undefined,status:activeType!=='delivery'&&filters.status!=='all'?filters.status:undefined,constructionStatus:activeType==='delivery'&&filters.constructionStatus!=='all'?filters.constructionStatus:undefined,debuggingStatus:activeType==='delivery'&&filters.debuggingStatus!=='all'?filters.debuggingStatus:undefined,acceptanceStatus:activeType==='delivery'&&filters.acceptanceStatus!=='all'?filters.acceptanceStatus:undefined,createdFrom:filters.createdStart?new Date(filters.createdStart+'T00:00:00+08:00').toISOString():undefined,createdTo:filters.createdEnd?new Date(new Date(filters.createdEnd+'T00:00:00+08:00').getTime()+86400000).toISOString():undefined}),[activeType,page,filters]);
  const {data,isLoading,isFetching,isError,error,refetch}=useTicketList(params);

  return (
    <div className={activeType === 'delivery' ? 'w-full min-w-0' : 'mx-auto max-w-5xl p-8'}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{TICKET_TYPE_LABELS[activeType]}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {TICKET_TYPE_LABELS[activeType]}的全流程管理
          </p>
        </div>
        <Button onClick={() => setCreateType(activeType)}>
          <Plus className="h-4 w-4" />
          新建工单
        </Button>
      </div>

      <TicketListFilters value={draft} onChange={setDraft} ticketType={activeType} onSearch={()=>{if(page===1&&JSON.stringify(draft)===JSON.stringify(filters))void refetch();setFilters({...draft});setPage(1);}} onReset={()=>{setDraft({...emptyTicketFilters});setFilters({...emptyTicketFilters});setPage(1);}}/>

      <div className="mt-4">
        {isError ? (
          <div className="rounded-xl border p-10 text-center">
            <p className="text-sm text-muted-foreground">
              {readTicketError(error, '工单加载失败，请稍后重试')}
            </p>
            <Button variant="outline" size="sm" className="mt-4" onClick={() => void refetch()}>
              重试
            </Button>
          </div>
        ) : isLoading ? (
          <TicketListSkeleton />
        ) : (
          <TicketTable
            delivery={activeType === 'delivery'}
            items={data?.items ?? []}
            total={data?.total ?? 0}
            page={page}
            pageSize={PAGE_SIZE}
            loading={isFetching}
            onPageChange={setPage}
          />
        )}
      </div>

      {createType === 'delivery' && (
        <DeliveryCreateDialog
          open
          onOpenChange={(next) => setCreateType(next ? 'delivery' : null)}
        />
      )}
      {createType === 'aftersales' && (
        <AftersalesCreateDialog
          open
          onOpenChange={(next) => setCreateType(next ? 'aftersales' : null)}
        />
      )}
    </div>
  );
};

export default TicketsPage;
