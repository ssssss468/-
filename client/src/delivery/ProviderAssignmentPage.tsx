import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { ProviderAssignmentDocument } from '@shared/provider-assignment';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
    [keyword, setKeyword] = useState(''),
    [page, setPage] = useState(1),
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
  const people = useQuery({
    queryKey: ['assignment-people', id, keyword, page],
    queryFn: async () =>
      (
        await http.get<{ items: { id: string; name: string }[]; hasMore: boolean }>(
          api + '/' + id + '/people',
          { params: { keyword, page } },
        )
      ).data,
    enabled: !!q.data?.canComplete,
    retry: false,
  });
  const [picked, setPicked] = useState<{ id: string; name: string }[]>([]);
  const options = [
    ...new Map(
      [...(q.data?.selectedStaff ?? []), ...picked, ...(people.data?.items ?? [])].map((p) => [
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
        <SelectContent>
          {options.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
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
                  <Link className="text-primary" to={'/delivery/tickets/' + id}>
                    查看工单
                  </Link>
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
                  <div className="space-y-2">
                    <Label htmlFor="assignment-search">搜索服务人员</Label>
                    <Input
                      id="assignment-search"
                      value={keyword}
                      maxLength={100}
                      onChange={(e) => {
                        setKeyword(e.target.value);
                        setPage(1);
                      }}
                    />
                  </div>
                  {people.isError && <p role="alert">{getApiErrorMessage(people.error)}</p>}
                  {field('施工服务商', construction, setConstruction)}
                  {q.data.needsDebug ? (
                    field('调试服务商', debug, setDebug)
                  ) : (
                    <p className="text-sm text-muted-foreground">无需调试</p>
                  )}
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={page === 1}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      上一页
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!people.data?.hasMore}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      下一页
                    </Button>
                  </div>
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
    </main>
  );
}
