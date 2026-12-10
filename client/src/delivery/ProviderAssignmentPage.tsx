import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { ProviderAssignmentDetails as Details, ProviderAssignmentDocument } from '@shared/provider-assignment';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import ProviderAssignmentDetails from './ProviderAssignmentDetails';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { getApiErrorMessage } from '@/lib/api-error';
const api = '/api/delivery-migrated/provider-assignment';
export default function ProviderAssignmentPage() {
  const { id } = useParams(),
    cache = useQueryClient();
  const [construction, setConstruction] = useState(''),
    [debug, setDebug] = useState(''),
    [detailsOpen, setDetailsOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const q = useQuery({
    queryKey: ['provider-assignment', id],
    queryFn: async () =>
      (
        await http.get<
          ProviderAssignmentDocument
        >(api + '/' + id)
      ).data,
    retry: false,
  });
  useEffect(() => {
    if (q.data) {
      setConstruction(q.data.constructionStaffId);
      setDebug(q.data.needsDebug ? q.data.debugStaffId : '');
    }
  }, [q.data]);
  const people = useInfiniteQuery({
    queryKey: ['assignment-people', id],
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) =>
      (await http.get<{ items: { id: string; name: string }[]; hasMore: boolean }>(
        api + '/' + id + '/people', { params: { page: pageParam }, signal },
      )).data,
    getNextPageParam: (last, pages) => last.hasMore ? pages.length + 1 : undefined,
    enabled: !!q.data?.canComplete,
    retry: false,
  });
  const details = useQuery({
    queryKey: ['provider-assignment-details', id, q.data?.revision],
    queryFn: async () => (await http.get<Details>(api + '/' + id + '/details')).data,
    enabled: detailsOpen && !!q.data,
    retry: false,
  });
  const [picked, setPicked] = useState<{ id: string; name: string }[]>([]);
  const options = [
    ...new Map(
      [...(q.data?.selectedStaff ?? []), ...picked, ...(people.data?.pages.flatMap(page => page.items) ?? [])].map((p) => [
        p.id,
        p,
      ]),
    ).values(),
  ];
  const field = (label: string, value: string, set: (value: string) => void) => (
    <div className="space-y-2">
      <Label>{label} *</Label>
      <Select
        value={value || undefined}
        onValueChange={(v) => {
          set(v);
          const person = options.find((p) => p.id === v);
          if (person) setPicked((old) => [...old.filter((p) => p.id !== v), person]);
        }}
      >
        <SelectTrigger className="w-full" aria-label={label}>
          <SelectValue placeholder={'请选择' + label} />
        </SelectTrigger>
        <SelectContent onScrollCapture={event => {
          const target = event.target as HTMLElement;
          if (target.scrollTop + target.clientHeight >= target.scrollHeight - 80 && people.hasNextPage && !people.isFetching)
            void people.fetchNextPage();
        }}>
          {options.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
          {people.isFetchingNextPage && <p className="p-2 text-sm text-muted-foreground">正在加载…</p>}
        </SelectContent>
      </Select>
    </div>
  );
  return (
    <main className="mx-auto max-w-3xl space-y-5 p-6">
      <Link className="text-primary" to="/delivery/tickets/delivery">
        返回交付工单
      </Link>
      <Card>
        <CardHeader>
          <CardTitle>确认施工及调试服务商</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {q.isLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : q.isError ? (
            <p role="alert">{getApiErrorMessage(q.error)}</p>
          ) : q.data ? (
            <>
              <div className="space-y-2 text-sm">
                <p>工单号：{q.data.ticketNo}</p>
                <p>项目名称：{q.data.projectName}</p>
                <Button type="button" variant="outline" onClick={() => setDetailsOpen(true)}>查看工单</Button>
              </div>
              {q.data.job.state === 'complete' ? (
                <div className="space-y-2">
                  <p className="text-green-700">服务商已确认并回填工单</p>
                  <p>
                    施工服务商：
                    {options.find((p) => p.id === q.data!.constructionStaffId)?.name || '—'}
                  </p>
                  {q.data.needsDebug && (
                    <p>
                      调试服务商：{options.find((p) => p.id === q.data!.debugStaffId)?.name || '—'}
                    </p>
                  )}

                </div>
              ) : q.data.canComplete ? (
                <form
                  className="space-y-4"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError('');
                    if (!construction || (q.data.needsDebug && !debug)) {
                      setError('请填写必填服务商');
                      return;
                    }
                    setBusy(true);
                    try {
                      await http.post(api + '/' + id + '/complete', {
                        constructionStaffId: construction,
                        debugStaffId: q.data.needsDebug ? debug : '',
                        revision: q.data.revision,
                      });
                      await Promise.all([
                        cache.invalidateQueries({ queryKey: ['provider-assignment', id] }),
                        cache.invalidateQueries({ queryKey: ['tickets'] }),
                        cache.invalidateQueries({ queryKey: ['ticket', id] }),
                      ]);
                    } catch (reason) {
                      setError(getApiErrorMessage(reason));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {people.isError && <p role="alert">{getApiErrorMessage(people.error)}</p>}
                  {field('施工服务商', construction, setConstruction)}
                  {q.data.needsDebug ? (
                    field('调试服务商', debug, setDebug)
                  ) : (
                    <p className="text-sm text-muted-foreground">无需调试</p>
                  )}
                  {error && (
                    <p role="alert" className="text-destructive">
                      {error}
                    </p>
                  )}
                  <Button type="submit" disabled={busy || people.isFetching}>
                    {busy ? '提交中…' : '提交并回填工单'}
                  </Button>
                </form>
              ) : (
                <p>请由服务商确认群成员办理。</p>
              )}
            </>
          ) : null}
        </CardContent>
      </Card>
      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader><DialogTitle>工单信息</DialogTitle></DialogHeader>
          {details.isLoading ? <Skeleton className="h-64 w-full"/> : details.isError ? <p role="alert">{getApiErrorMessage(details.error)}</p> : details.data ? <ProviderAssignmentDetails data={details.data}/> : null}
        </DialogContent>
      </Dialog>
    </main>
  );
}
