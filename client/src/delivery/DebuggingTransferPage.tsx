import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@client/src/components/ui/select';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import type { ExternalDebugTransferDocument } from '@shared/delivery-source/debugging-transfer';

export default function DebuggingTransferPage() {
  const { id, requestId } = useParams<{ id: string; requestId: string }>();
  const [staffId, setStaffId] = useState('');
  const cache = useQueryClient();
  const queryKey = ['external-debugging-transfer', id, requestId];
  const url = '/api/delivery-migrated/debugging/tickets/' + id + '/transfer/external/' + requestId;
  const info = useQuery({
    queryKey, enabled: !!id && !!requestId, retry: false,
    queryFn: async () => (await http.get<ExternalDebugTransferDocument>(url)).data,
  });
  const submit = useMutation({
    mutationFn: async () => (await http.post<{ assigneeName: string; executionUrl: string }>(url, { staffId })).data,
    onSuccess: async result => {
      cache.setQueryData<ExternalDebugTransferDocument>(queryKey, previous =>
        previous && { ...previous, ...result, state: 'completed', options: [] },
      );
      await cache.invalidateQueries({ queryKey });
    },
  });
  const doc = info.data;
  return <main className="mx-auto max-w-2xl space-y-4 p-4">
    <h1 className="text-xl font-semibold">外部调试转派</h1>
    {info.isLoading && <p>正在读取转派待办…</p>}
    {info.error && <p role="alert">{getErrorMessage(info.error, '无法读取转派待办')}</p>}
    {doc && !info.error && <section className="space-y-4 rounded-xl border bg-background p-4">
      <header>
        <h2 className="font-semibold">{doc.title}</h2>
        <p className="text-sm text-muted-foreground">{doc.ticketNo}</p>
      </header>
      {doc.state === 'expired' && <p role="status">工单已变更，请通过最新转派待办办理。</p>}
      {doc.state === 'completed' && <div className="space-y-2">
        <p role="status">调试服务商已回填为 {doc.assigneeName}。</p>
        {doc.executionUrl && <label className="block space-y-1 text-sm">
          <span>执行工单链接（可转交调试服务商）</span>
          <Input type="url" value={doc.executionUrl} readOnly
            onFocus={event => event.target.select()} />
        </label>}
      </div>}
      {doc.state === 'pending' && <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 border-y py-4 text-sm">
        <dt className="text-muted-foreground">服务地址</dt>
        <dd className="break-words">{doc.serviceAddress || '未填写'}</dd>
        <dt className="text-muted-foreground">调试要求</dt>
        <dd>{doc.debugRequirement || '未填写'}</dd>
        <dt className="text-muted-foreground">调试交底资料</dt>
        <dd className="whitespace-pre-wrap break-words">{doc.debugProjectList || '暂无资料'}</dd>
      </dl>}
      {doc.state === 'pending' && <form className="space-y-3" onSubmit={event => { event.preventDefault(); if (staffId && !submit.isPending) submit.mutate(); }}>
        <label className="block space-y-1 text-sm">
          <span>新的外部调试服务商</span>
          <Select value={staffId} onValueChange={setStaffId} disabled={submit.isPending}>
            <SelectTrigger className="w-full" aria-label="新的外部调试服务商">
              <SelectValue placeholder="请选择" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">请选择</SelectItem>
              {doc.options.map(person => <SelectItem key={person.id} value={person.id}>{person.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
        <Button type="submit" disabled={!staffId || submit.isPending}>确认回填</Button>
        {submit.error && <p role="alert">{getErrorMessage(submit.error, '外部调试转派回填失败')}</p>}
      </form>}
    </section>}
  </main>;
}
