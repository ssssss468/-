import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { toast } from 'sonner';
import { Button } from '@client/src/components/ui/button';
import { Checkbox } from '@client/src/components/ui/checkbox';
import { Skeleton } from '@client/src/components/ui/skeleton';
import type { DebugBriefingDocument, DebugBriefingSaveInput } from '@shared/delivery-source/debugging-transfer';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { briefingFile } from './BriefingFile';

export default function DebuggingBriefingPage() {
  const { id } = useParams<{ id: string }>();
  return <DebuggingBriefingContent key={id} id={id} />;
}

function DebuggingBriefingContent({ id }: { id?: string }) {
  const cache = useQueryClient();
  const queryKey = ['debug-briefing', id];
  const url = '/api/delivery-migrated/debugging/tickets/' + id + '/briefing';
  const query = useQuery({
    queryKey,
    enabled: !!id,
    retry: false,
    queryFn: async () => (await http.get<DebugBriefingDocument>(url)).data,
  });
  const doc = query.data;
  const [selected, setSelected] = useState<string[] | null>(null);
  const selectedIds = selected ?? doc?.selectedIds ?? [];
  const submit = useMutation({
    mutationFn: async (input: DebugBriefingSaveInput) =>
      (await http.post<DebugBriefingDocument>(url, input)).data,
    onSuccess: async (next) => {
      cache.setQueryData(queryKey, next);
      setSelected(null);
      toast.success('调试交底资料已保存');
      await Promise.all([
        cache.invalidateQueries({ queryKey }),
        cache.invalidateQueries({ queryKey: ['ticket', id] }),
        cache.invalidateQueries({ queryKey: ['m-ticket', id] }),
        cache.invalidateQueries({ queryKey: ['delivery-fields', id] }),
        cache.invalidateQueries({ queryKey: ['debugging-execution', id] }),
      ]);
    },
    onError: (error) => toast.error(getErrorMessage(error, '调试交底资料保存失败')),
  });
  const toggle = (fileId: string, checked: boolean) => {
    setSelected((current) => {
      const base = current ?? doc?.selectedIds ?? [];
      return checked
        ? [...base.filter((item) => item !== fileId), fileId]
        : base.filter((item) => item !== fileId);
    });
  };
  const busy = query.isFetching || submit.isPending;
  const canSubmit = !!doc?.canEdit && selectedIds.length > 0 && !busy;
  return (
    <main className="min-h-screen bg-muted/20 px-4 py-6 text-[15px] leading-6 [overflow-wrap:anywhere] sm:px-6 sm:py-8">
      <div className="mx-auto min-w-0 max-w-3xl space-y-5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">补充调试交底资料</h1>
        {query.isLoading && (
          <section className="space-y-4 rounded-2xl border bg-background p-5 shadow-sm sm:p-6">
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </section>
        )}
        {query.isError && (
          <div role="alert" className="space-y-3 rounded-2xl border bg-background p-5 text-sm shadow-sm sm:p-6">
            <p className="text-destructive">{getErrorMessage(query.error, '调试交底资料读取失败')}</p>
            <Button type="button" variant="outline" disabled={busy} onClick={() => void query.refetch()}>
              重新读取
            </Button>
          </div>
        )}
        {doc && !query.isError && (
          <section className="space-y-6 rounded-2xl border bg-background p-5 shadow-sm sm:p-6">
            <header>
              <h2 className="text-xl font-semibold leading-7 tracking-tight">{doc.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{doc.ticketNo}</p>
            </header>
            <div className="space-y-1 text-sm">
              <p className="font-medium text-muted-foreground">当前调试交底资料</p>
              {doc.items.length > 0 ? (
                <ul className="space-y-1">
                  {doc.items.map((file, index) => (
                    <li key={index}>{briefingFile(file.name, file.url)}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">尚未补充调试交底资料</p>
              )}
            </div>
            {!doc.canEdit && (
              <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {doc.reason || '当前不可补充调试交底资料'}
              </p>
            )}
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (canSubmit) submit.mutate({ revision: doc.revision, debugProjectListIds: selectedIds });
              }}
            >
              <div className="space-y-2 text-sm">
                <p className="font-medium">
                  调试交底资料 <span className="font-normal text-muted-foreground">（必填，可多选）</span>
                </p>
                {doc.options.length === 0 ? (
                  <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-700">
                    暂无有效调试交底资料，请联系管理员维护来源。
                  </p>
                ) : (
                  <div className="space-y-2">
                    {doc.options.map((file) => (
                      <label
                        key={file.id}
                        className="flex items-start gap-3 rounded-lg border bg-background p-3"
                      >
                        <Checkbox
                          className="mt-1"
                          aria-label={'选择 ' + file.name}
                          checked={selectedIds.includes(file.id)}
                          disabled={!doc.canEdit || submit.isPending}
                          onCheckedChange={(value) => toggle(file.id, value === true)}
                        />
                        <span className="min-w-0 flex-1">{briefingFile(file.name, file.url)}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <Button className="h-11 w-full rounded-lg px-5 text-sm font-medium sm:w-auto" type="submit" disabled={!canSubmit}>
                {submit.isPending ? '正在保存…' : '保存调试交底资料'}
              </Button>
              {submit.error && (
                <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                  {getErrorMessage(submit.error, '调试交底资料保存失败')}
                </p>
              )}
            </form>
          </section>
        )}
      </div>
    </main>
  );
}
