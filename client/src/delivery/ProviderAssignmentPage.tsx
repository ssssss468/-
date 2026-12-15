import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { ProviderAssignmentDetails as Details, ProviderAssignmentDocument } from '@shared/provider-assignment';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import ProviderAssignmentDetails from './ProviderAssignmentDetails';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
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
    [checklist, setChecklist] = useState(''),
    [constructionProject, setConstructionProject] = useState(''),
    [debugProject, setDebugProject] = useState(''),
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
      setChecklist(q.data.constructionChecklistUrl ?? '');
      setConstructionProject(q.data.constructionProjectList ?? '');
      setDebugProject(q.data.debugProjectList ?? '');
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
  const providers = useQuery({
    queryKey: ['assignment-providers', id],
    queryFn: async () =>
      (await http.get<{ items: { id: string; name: string }[] }>(
        api + '/' + id + '/providers',
      )).data,
    enabled: !!q.data?.canComplete,
    retry: false,
  });
  const projectLists = useQuery({
    queryKey: ['assignment-project-lists', id],
    queryFn: async () =>
      (await http.get<{ items: { id: string; name: string }[] }>(
        api + '/' + id + '/project-lists',
      )).data,
    enabled: !!q.data?.canComplete,
    retry: false,
  });
  const [constructionProvider, setConstructionProvider] = useState(''),
    [debugProvider, setDebugProvider] = useState('');
  const constructionStaff = useQuery({
    queryKey: ['assignment-provider-staff', id, constructionProvider],
    queryFn: async () =>
      (await http.get<{ items: { id: string; name: string }[] }>(
        api + '/' + id + '/provider-staff', { params: { providerId: constructionProvider } },
      )).data,
    enabled: !!q.data?.canComplete && !!constructionProvider,
    retry: false,
  });
  const debugStaff = useQuery({
    queryKey: ['assignment-provider-staff', id, debugProvider],
    queryFn: async () =>
      (await http.get<{ items: { id: string; name: string }[] }>(
        api + '/' + id + '/provider-staff', { params: { providerId: debugProvider } },
      )).data,
    enabled: !!q.data?.canComplete && !!debugProvider,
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
  const providerList = providers.data?.items ?? [];
  const staffOf = (providerId: string, staffData?: { items: { id: string; name: string }[] }) =>
    staffData?.items ?? options.filter((p) => p.id);
  const field = (
    label: string,
    value: string,
    set: (value: string) => void,
    providerId: string,
    setProvider: (value: string) => void,
    staffData?: { items: { id: string; name: string }[] },
    staffLoading?: boolean,
    staffError?: unknown,
    required = true,
  ) => (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label>{label.replace('服务商', '') + '服务商'}{required ? ' *' : ''}</Label>
        <Select
          value={providerId || undefined}
          onValueChange={(v) => {
            setProvider(v);
            set('');
            if (label === '调试服务商') setDebugProject('');
          }}
        >
          <SelectTrigger className="w-full" aria-label={'选择' + label.replace('服务商', '') + '服务商'}>
            <SelectValue placeholder="请选择服务商" />
          </SelectTrigger>
          <SelectContent className="max-h-60">
            {providers.isLoading ? (
              <p className="p-2 text-sm text-muted-foreground">正在加载服务商…</p>
            ) : providers.isError ? (
              <p className="p-2 text-sm text-destructive">{getApiErrorMessage(providers.error)}</p>
            ) : (
              providerList.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>{label.replace('服务商', '')}人员{required ? ' *' : ''}</Label>
        <Select
          value={value || undefined}
          onValueChange={(v) => {
            set(v);
            if (label === '调试服务商') setDebugProject('');
            const person = options.find((p) => p.id === v);
            if (person) setPicked((old) => [...old.filter((p) => p.id !== v), person]);
          }}
        >
          <SelectTrigger className="w-full" aria-label={label.replace('服务商', '') + '人员'}>
            <SelectValue placeholder={providerId ? '请选择人员' : '请先选择服务商'} />
          </SelectTrigger>
          <SelectContent>
            {!providerId ? (
              <p className="p-2 text-sm text-muted-foreground">请先选择服务商</p>
            ) : staffLoading ? (
              <p className="p-2 text-sm text-muted-foreground">正在加载人员…</p>
            ) : staffError ? (
              <p className="p-2 text-sm text-destructive">{getApiErrorMessage(staffError)}</p>
            ) : (
              (staffOf(providerId, staffData) ?? []).map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))
            )}
            {(!providerId || staffData?.items?.length) && people.isFetchingNextPage && (
              <p className="p-2 text-sm text-muted-foreground">正在加载…</p>
            )}
          </SelectContent>
        </Select>
      </div>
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
                  {q.data.needsDebug && (
                    <p>
                      调试服务商：{options.find((p) => p.id === q.data!.debugStaffId)?.name || '—'}
                    </p>
                  )}
                  <p>
                    施工服务商：
                    {options.find((p) => p.id === q.data!.constructionStaffId)?.name || '—'}
                  </p>
                  {q.data.constructionChecklistUrl ? (
                    <p>
                      施工清单：
                      <a
                        className="text-primary underline"
                        href={q.data.constructionChecklistUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        点击查看文档
                      </a>
                    </p>
                  ) : null}
                  {q.data.constructionProjectList ? (
                    <p>施工交底资料：{q.data.constructionProjectList}</p>
                  ) : null}
                  {q.data.needsDebug && q.data.debugProjectList ? (
                    <p>调试交底资料：{q.data.debugProjectList}</p>
                  ) : null}

                </div>
              ) : q.data.canComplete ? (
                <form
                  className="space-y-4"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setError('');
                    if (!construction || !checklist.trim() || !constructionProject) {
                      setError('请填写施工服务商、施工清单和施工交底资料');
                      return;
                    }
                    if (q.data.needsDebug && debug && !debugProject) {
                      setError('填写了调试服务商时调试交底资料必填');
                      return;
                    }
                    setBusy(true);
                    try {
                      if (checklist && !/^https?:\/\//i.test(checklist.trim())) {
                        setError('施工清单请填写 http(s) 链接');
                        setBusy(false);
                        return;
                      }
                      await http.post(api + '/' + id + '/complete', {
                        constructionStaffId: construction,
                        debugStaffId: q.data.needsDebug ? debug : '',
                        constructionChecklistUrl: checklist.trim(),
                        constructionProjectList: constructionProject,
                        debugProjectList: q.data.needsDebug && debug ? debugProject : '',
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
                  {q.data.needsDebug ? (
                    field('调试服务商', debug, setDebug, debugProvider, setDebugProvider, debugStaff.data, debugStaff.isLoading, debugStaff.isError, false)
                  ) : (
                    <p className="text-sm text-muted-foreground">无需调试</p>
                  )}
                  {field('施工服务商', construction, setConstruction, constructionProvider, setConstructionProvider, constructionStaff.data, constructionStaff.isLoading, constructionStaff.isError)}
                  <div className="space-y-2">
                    <Label htmlFor="construction-checklist">施工清单（飞书在线文档链接） *</Label>
                    <Input
                      id="construction-checklist"
                      type="url"
                      inputMode="url"
                      placeholder="https://xxx.feishu.cn/docs/..."
                      value={checklist}
                      onChange={(e) => setChecklist(e.target.value)}
                    />
                    {checklist && /^https?:\/\//i.test(checklist.trim()) && (
                      <p className="text-sm text-muted-foreground">
                        提交后将回填工单，点击可{' '}
                        <a
                          className="text-primary underline"
                          href={checklist.trim()}
                          target="_blank"
                          rel="noreferrer"
                        >
                          查看文档
                        </a>
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label>施工交底资料 *</Label>
                    <Select
                      value={constructionProject || undefined}
                      onValueChange={setConstructionProject}
                    >
                      <SelectTrigger className="w-full" aria-label="施工交底资料">
                        <SelectValue placeholder={projectLists.isLoading ? '正在加载…' : '请选择施工交底资料'} />
                      </SelectTrigger>
                      <SelectContent className="max-h-60">
                        {projectLists.isLoading ? (
                          <p className="p-2 text-sm text-muted-foreground">正在加载交底资料选项…</p>
                        ) : projectLists.isError ? (
                          <p className="p-2 text-sm text-destructive">{getApiErrorMessage(projectLists.error)}</p>
                        ) : (
                          (projectLists.data?.items ?? []).map((o) => (
                            <SelectItem key={o.id} value={o.name}>
                              {o.name}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  {q.data.needsDebug && debug ? (
                    <div className="space-y-2">
                      <Label>调试交底资料 *</Label>
                      <Select
                        value={debugProject || undefined}
                        onValueChange={setDebugProject}
                      >
                        <SelectTrigger className="w-full" aria-label="调试交底资料">
                          <SelectValue placeholder={projectLists.isLoading ? '正在加载…' : '请选择调试交底资料'} />
                        </SelectTrigger>
                        <SelectContent className="max-h-60">
                          {projectLists.isLoading ? (
                            <p className="p-2 text-sm text-muted-foreground">正在加载交底资料选项…</p>
                          ) : projectLists.isError ? (
                            <p className="p-2 text-sm text-destructive">{getApiErrorMessage(projectLists.error)}</p>
                          ) : (
                            (projectLists.data?.items ?? []).map((o) => (
                              <SelectItem key={o.id} value={o.name}>
                                {o.name}
                              </SelectItem>
                            ))
                          )}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}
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
