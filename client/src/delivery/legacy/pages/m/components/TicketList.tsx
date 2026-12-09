import { useMemo } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ClipboardList } from 'lucide-react';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@client/src/delivery/legacy/components/ui/empty';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import type { TicketItem } from '@shared/delivery-source/api.interface';
import { fetchTicketPage } from '../api';
import { readErrorMessage } from '../utils';
import { TicketCard } from './TicketCard';

interface TicketListProps {
  staffId: string;
  statuses: string[];
  listKey: string;
  staffsLoading: boolean;
}

const TicketListSkeleton = () => (
  <div className="space-y-3">
    {[0, 1, 2].map((item) => (
      <div key={item} className="rounded-xl border bg-background p-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
        <Skeleton className="mt-3 h-4 w-3/4" />
        <div className="mt-3 flex gap-2">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
        <Skeleton className="mt-3 h-3 w-2/3" />
        <Skeleton className="mt-2 h-3 w-1/2" />
      </div>
    ))}
  </div>
);

const TicketListEmpty = () => (
  <Empty className="rounded-xl border bg-background">
    <EmptyHeader>
      <EmptyMedia variant="icon">
        <ClipboardList />
      </EmptyMedia>
      <EmptyTitle>暂无待办工单</EmptyTitle>
    </EmptyHeader>
  </Empty>
);

export const TicketList = ({
  staffId,
  statuses,
  listKey,
  staffsLoading,
}: TicketListProps) => {
  const query = useInfiniteQuery({
    queryKey: ['m-tickets', listKey, staffId, statuses],
    queryFn: ({ pageParam }) =>
      fetchTicketPage(staffId, statuses, pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? lastPage.page + 1 : undefined,
    enabled: Boolean(staffId),
    retry: false,
    refetchOnWindowFocus: 'always',
  });

  const items = useMemo(() => {
    const map = new Map<string, TicketItem>();
    query.data?.pages.forEach((page) => {
      page.items.forEach((ticket: TicketItem) => {
        map.set(ticket.id, ticket);
      });
    });
    return Array.from(map.values());
  }, [query.data]);

  if (!staffId) {
    return staffsLoading ? <TicketListSkeleton /> : <TicketListEmpty />;
  }

  if (query.isLoading) return <TicketListSkeleton />;

  if (query.isError) {
    return (
      <div className="rounded-xl border bg-background p-6 text-center">
        <p className="text-sm text-destructive">
          {readErrorMessage(query.error)}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => {
            void query.refetch();
          }}
        >
          重新加载
        </Button>
      </div>
    );
  }

  if (items.length === 0) {
    return <TicketListEmpty />;
  }

  return (
    <div className="space-y-3">
      {items.map((ticket: TicketItem) => (
        <TicketCard key={ticket.id} ticket={ticket} />
      ))}
      {query.hasNextPage ? (
        <Button
          variant="outline"
          className="w-full"
          disabled={query.isFetchingNextPage}
          onClick={() => {
            void query.fetchNextPage();
          }}
        >
          {query.isFetchingNextPage ? '加载中' : '加载更多'}
        </Button>
      ) : (
        <p className="py-2 text-center text-xs text-muted-foreground">
          没有更多
        </p>
      )}
    </div>
  );
};
