import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@client/src/components/ui/select';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import type { ExternalDebugTransferDocument, ExternalDebugTransferInput, ExternalDebugTransferResult } from '@shared/delivery-source/debugging-transfer';
import { briefingFile } from './BriefingFile';

export default function DebuggingTransferPage() {
  const { id, requestId } = useParams<{ id: string; requestId: string }>();
  return <DebuggingTransferContent key={id + ':' + requestId} id={id} requestId={requestId} />;
}

function DebuggingTransferContent({ id, requestId }: { id?: string; requestId?: string }) {
  const [staffId, setStaffId] = useState('');
  const [staffKeyword, setStaffKeyword] = useState('');
  const [projectListId, setProjectListId] = useState<string | null>(null);
  const cache = useQueryClient();
  const queryKey = ['external-debugging-transfer', id, requestId];
  const url = '/api/delivery-migrated/debugging/tickets/' + id + '/transfer/external/' + requestId;
  const info = useQuery({
    queryKey, enabled: !!id && !!requestId, retry: false,
    queryFn: async () => (await http.get<ExternalDebugTransferDocument>(url)).data,
  });
  const submit = useMutation({
    mutationFn: async (input: ExternalDebugTransferInput) =>
      (await http.post<ExternalDebugTransferResult>(url, input)).data,
    onSuccess: async result => {
      cache.setQueryData<ExternalDebugTransferDocument>(queryKey, previous =>
        previous && {
          ...previous, ...result, state: 'completed', options: [], projectListOptions: [],
          selectedDebugProjectListId: null, briefingReselectRequired: false,
        },
      );
      await cache.invalidateQueries({ queryKey });
    },
  });
  const doc = info.data;
  const selectedProjectListId = projectListId ?? doc?.selectedDebugProjectListId ?? '';
  const selectedFile = doc?.projectListOptions.find(file => file.id === selectedProjectListId);
  const staffOptions = (doc?.options ?? []).filter(person => !staffKeyword.trim() || person.name.toLocaleLowerCase().includes(staffKeyword.trim().toLocaleLowerCase()));
  const busy = info.isFetching || submit.isPending;
  const canSubmit = !!doc?.options.some(person => person.id === staffId) && !!selectedFile && !busy;
  return <main className="mx-auto min-w-0 max-w-2xl space-y-4 p-4 [overflow-wrap:anywhere]">
    <h1 className="text-xl font-semibold">外部调试转派</h1>
    <Button type="button" variant="outline" disabled={busy}
      onClick={() => { void info.refetch(); }}>重新读取</Button>
    {info.isLoading && <p>正在读取转派待办…</p>}
    {info.error && <div role="alert" className="space-y-1 text-sm">
      <p>{getErrorMessage(info.error, '无法读取转派待办')}</p>
      <p>{submit.isSuccess
        ? '本次回填已提交成功，结果回读失败。请重新读取核对，无需重复提交。'
        : '请重新读取后继续办理，当前选择会保留。'}</p>
    </div>}
    {doc && !info.error && <section className="space-y-4 rounded-xl border bg-background p-4">
      <header>
        <h2 className="font-semibold">{doc.title}</h2>
        <p className="text-sm text-muted-foreground">{doc.ticketNo}</p>
      </header>
      {doc.state === 'expired' && <p role="status">工单已变更，请通过最新转派待办办理。</p>}
      {doc.state === 'completed' && <div className="space-y-2">
        <p role="status">调试服务商已回填为 {doc.assigneeName}。</p>
        <p className="text-sm">本次调试交底资料：{briefingFile(doc.debugProjectList, doc.debugProjectListUrl) || '历史转派未记录资料快照'}</p>
        {doc.executionUrl && <label className="block space-y-1 text-sm">
          <span>执行工单链接（可转交调试服务商）</span>
          <Input type="url" value={doc.executionUrl} readOnly
            onFocus={event => event.target.select()} />
        </label>}
      </div>}
      {doc.state === 'pending' && <dl className="grid grid-cols-1 gap-2 border-y py-4 text-sm sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-3">
        <dt className="text-muted-foreground">服务地址</dt>
        <dd className="break-words">{doc.serviceAddress || '未填写'}</dd>
        <dt className="text-muted-foreground">调试要求</dt>
        <dd className="min-w-0 whitespace-pre-wrap">{doc.debugRequirement || '未填写'}</dd>
        <dt className="text-muted-foreground">当前调试交底资料</dt>
        <dd className="whitespace-pre-wrap break-words">{briefingFile(doc.debugProjectList, doc.debugProjectListUrl) || '暂无资料'}</dd>
      </dl>}
      {doc.state === 'pending' && <form className="space-y-3" onSubmit={event => {
        event.preventDefault();
        if (canSubmit) submit.mutate({ staffId, revision: doc.revision, debugProjectListId: selectedProjectListId });
      }}>
        <label className="block space-y-1 text-sm">
          <span>新的外部调试服务商</span>
          <Input aria-label="搜索外部调试服务商" placeholder="输入姓名搜索" value={staffKeyword} onChange={event => setStaffKeyword(event.target.value)} disabled={busy} />
          <Select value={staffId} onValueChange={setStaffId} disabled={busy}>
            <SelectTrigger className="h-auto min-h-11 w-full min-w-0 whitespace-normal text-left sm:min-h-9 [&_[data-slot=select-value]]:line-clamp-none [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:break-words" aria-label="新的外部调试服务商">
              <SelectValue placeholder="请选择" />
            </SelectTrigger>
            <SelectContent className="w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)]">
              <SelectItem value="">请选择</SelectItem>
              {staffOptions.map(person => <SelectItem className="min-h-11 whitespace-normal [overflow-wrap:anywhere]" key={person.id} value={person.id}>{person.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
        <label className="block space-y-1 text-sm">
          <span>调试交底资料（必填）</span>
          <Select value={selectedProjectListId} onValueChange={setProjectListId} disabled={busy}>
            <SelectTrigger className="h-auto min-h-11 w-full min-w-0 whitespace-normal text-left sm:min-h-9 [&_[data-slot=select-value]]:line-clamp-none [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:break-words" aria-label="调试交底资料">
              <SelectValue placeholder="请选择调试交底资料" />
            </SelectTrigger>
            <SelectContent className="w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)]">
              <SelectItem value="">请选择调试交底资料</SelectItem>
              {doc.projectListOptions.map(file => <SelectItem className="min-h-11 whitespace-normal [overflow-wrap:anywhere]" key={file.id} value={file.id}>{file.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
        {doc.briefingReselectRequired && <p role="status" className="text-sm">
          当前历史资料不在有效调试目录中，请重新选择调试交底资料。
        </p>}
        {!doc.projectListOptions.length && <p role="alert">暂无有效调试交底资料，暂不能回填。</p>}
        {selectedFile && <p className="text-sm">已选资料：{briefingFile(selectedFile.name, selectedFile.url)}</p>}
        <Button className="h-auto min-h-11 w-full whitespace-normal sm:min-h-9 sm:w-auto" type="submit" disabled={!canSubmit}>确认回填</Button>
        {submit.error && <p role="alert">{getErrorMessage(submit.error, '外部调试转派回填失败')}</p>}
      </form>}
    </section>}
  </main>;
}
