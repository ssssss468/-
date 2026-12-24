import { useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { ChevronRight, Plus, RefreshCw, Search } from 'lucide-react';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { Skeleton } from '@client/src/components/ui/skeleton';
import type {
  LicenseItem,
  LicenseList,
} from '@shared/delivery-source/license.interface';
import {
  LICENSE_APPLY_STATUS_OPTIONS,
  LICENSE_STATUS_LABEL,
} from '@shared/delivery-source/license.interface';
import {
  LICENSE_MOBILE_PAGE_SIZE,
  licenseStatusTone,
  readLicenseMobileError,
  savedDateTime,
} from './license-mobile-utils';

interface LicenseMobileListProps {
  enabled: boolean;
  refreshToken: number;
  onOpenDetail: (row: LicenseItem) => void;
  onCreate: () => void;
  onRefresh: () => void;
}

const ListSkeleton = () => (
  <div className="space-y-3" aria-busy="true">
    {[0, 1, 2, 3].map(item => (
      <div key={item} className="license-mobile-card space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <div className="flex items-center justify-between gap-2 border-t pt-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-4 w-16" />
        </div>
      </div>
    ))}
  </div>
);

function LicenseCard({
  row,
  onOpen,
}: {
  row: LicenseItem;
  onOpen: (row: LicenseItem) => void;
}) {
  const status = row.apply_status_code;
  const statusLabel = row.apply_status || LICENSE_STATUS_LABEL[status ?? -1] || '未知状态';
  return (
    <button
      type="button"
      onClick={() => onOpen(row)}
      aria-label={`查看软件授权申请 ${row.license_code ?? row.project_name}`}
      className="license-mobile-card block w-full p-4 text-left transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-xs text-muted-foreground">
          {row.license_code || '未生成编号'}
        </span>
        <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-medium ${licenseStatusTone(status)}`}>
          {statusLabel}
        </span>
      </div>
      <h2 className="mt-2 break-words text-base font-semibold leading-snug text-foreground">
        {row.project_name || '未命名软件授权申请'}
      </h2>
      <p className="mt-1.5 break-words text-sm text-muted-foreground">
        {row.apply_type || '软件授权申请'}
      </p>
      {row.remark && (
        <p className="mt-2 line-clamp-2 break-words text-xs leading-5 text-muted-foreground">
          备注：{row.remark}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">
          {row.apply_user || '—'} · {savedDateTime(row.apply_time)}
        </span>
        <span className="inline-flex shrink-0 items-center gap-0.5 text-sm font-medium text-primary">
          查看详情 <ChevronRight className="size-4" aria-hidden />
        </span>
      </div>
    </button>
  );
}

export default function LicenseMobileList({
  enabled,
  refreshToken,
  onOpenDetail,
  onCreate,
  onRefresh,
}: LicenseMobileListProps) {
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState<number | undefined>(undefined);

  useEffect(() => {
    const timer = window.setTimeout(() => setKeyword(keywordInput.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [keywordInput]);

  const query = useInfiniteQuery({
    queryKey: ['mobile-license-list', keyword, status, refreshToken],
    queryFn: async ({ pageParam }) => {
      const response = await http.post<{ data: LicenseList }>(
        '/api/delivery-migrated/software-licenses/list',
        {
          page: pageParam,
          page_size: LICENSE_MOBILE_PAGE_SIZE,
          keyword: keyword || undefined,
          apply_status: status,
        },
      );
      if (response.status === 403) throw new Error('当前账号无软件授权申请权限');
      const data = response.data?.data;
      if (!data || !Array.isArray(data.items)) throw new Error('授权申请列表数据不完整');
      return data;
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((count, page) => count + page.items.length, 0);
      return loaded < lastPage.total && lastPage.items.length > 0 ? allPages.length + 1 : undefined;
    },
    enabled,
    retry: false,
    refetchOnWindowFocus: 'always',
  });

  const rows = useMemo(() => {
    const merged = new Map<string, LicenseItem>();
    query.data?.pages.forEach(page => page.items.forEach(item => merged.set(item.id, item)));
    return Array.from(merged.values());
  }, [query.data]);
  const total = query.data?.pages[0]?.total ?? 0;
  const loading = query.isPending || (query.isFetching && !query.data);

  return (
    <div className="space-y-4">
      <Button type="button" className="min-h-11 w-full" onClick={onCreate}>
        <Plus className="size-4" aria-hidden />发起软件授权申请
      </Button>

      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            value={keywordInput}
            onChange={event => setKeywordInput(event.target.value)}
            placeholder="搜索申请编号或子系统名称"
            aria-label="搜索软件授权申请"
            className="h-11 bg-background pl-9"
          />
        </div>
        <div className="license-mobile-scroll-tabs" role="group" aria-label="按申请状态筛选">
          <button
            type="button"
            aria-pressed={status === undefined}
            onClick={() => setStatus(undefined)}
            className={`min-h-9 shrink-0 rounded-full border px-3 text-sm font-medium ${status === undefined ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground'}`}
          >
            全部
          </button>
          {LICENSE_APPLY_STATUS_OPTIONS.filter(option => option.value >= 0).map(option => (
            <button
              key={option.value}
              type="button"
              aria-pressed={status === option.value}
              onClick={() => setStatus(option.value)}
              className={`min-h-9 shrink-0 rounded-full border px-3 text-sm font-medium ${status === option.value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground'}`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {loading ? '正在读取申请记录…' : `共 ${total} 条申请`}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-9"
          onClick={onRefresh}
          disabled={query.isFetching}
        >
          <RefreshCw className={`size-4 ${query.isFetching ? 'animate-spin' : ''}`} aria-hidden />刷新
        </Button>
      </div>

      {loading ? (
        <ListSkeleton />
      ) : query.isError ? (
        <div className="license-mobile-card space-y-3 p-6 text-center">
          <p role="alert" className="text-sm text-destructive">
            {readLicenseMobileError(query.error, '无法读取授权申请列表，请稍后重试')}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
            重新加载
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="license-mobile-card p-6 text-center">
          <p className="text-base font-medium text-foreground">
            {keyword || status !== undefined ? '没有符合条件的申请' : '暂无软件授权申请'}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {keyword || status !== undefined ? '可以调整搜索条件或筛选状态后重试。' : '点击上方按钮发起第一条软件授权申请。'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map(row => (
            <LicenseCard key={row.id} row={row} onOpen={onOpenDetail} />
          ))}
          {query.hasNextPage ? (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {query.isFetchingNextPage ? '加载中…' : '加载更多'}
            </Button>
          ) : (
            <p className="py-2 text-center text-xs text-muted-foreground">已显示全部申请</p>
          )}
        </div>
      )}
    </div>
  );
}
