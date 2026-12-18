import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@client/src/components/ui/select';
import { SearchableOptionSelect } from '@client/src/delivery/SearchableOptionSelect';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import type { ExternalDebugTransferDocument, ExternalDebugTransferInput, ExternalDebugTransferResult } from '@shared/delivery-source/debugging-transfer';
import type { DeliveryFieldDocument } from '@shared/delivery-source/delivery-fields';
import { briefingFile } from './BriefingFile';
import ProviderAssignmentDetails from './ProviderAssignmentDetails';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@client/src/components/ui/dialog';

export default function DebuggingTransferPage() {
  const { id, requestId } = useParams<{ id: string; requestId: string }>();
  return <DebuggingTransferContent key={id + ':' + requestId} id={id} requestId={requestId} />;
}

function DebuggingTransferContent({ id, requestId }: { id?: string; requestId?: string }) {
  const [staffId, setStaffId] = useState('');
  const [projectListId, setProjectListId] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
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
  const details = useQuery({
    queryKey: [...queryKey, 'details'],
    enabled: detailsOpen && !!id && !!requestId && !!doc,
    retry: false,
    queryFn: async () => (await http.get<{ document: DeliveryFieldDocument; ticketNo: string; title: string; createdAt: string }>(url + '/details')).data,
  });
  const selectedProjectListId = projectListId ?? doc?.selectedDebugProjectListId ?? '';
  const selectedFile = doc?.projectListOptions.find(file => file.id === selectedProjectListId);
  const busy = info.isFetching || submit.isPending;
  const canSubmit = !!doc?.options.some(person => person.id === staffId) && !!selectedFile && !busy;
  return <main className="min-h-screen bg-muted/20 px-4 py-6 text-[15px] leading-6 [overflow-wrap:anywhere] sm:px-6 sm:py-8">
    <div className="mx-auto min-w-0 max-w-3xl space-y-5">
    <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">外部调试转派</h1>
    <Button type="button" variant="outline" className="h-10 rounded-lg px-4 text-sm font-medium" disabled={busy}
      onClick={() => { void info.refetch(); }}>重新读取</Button>
    {info.isLoading && <p className="text-sm text-muted-foreground">正在读取转派待办…</p>}
    {info.error && <div role="alert" className="space-y-1 text-sm">
      <p>{getErrorMessage(info.error, '无法读取转派待办')}</p>
      <p>{submit.isSuccess
        ? '本次回填已提交成功，结果回读失败。请重新读取核对，无需重复提交。'
        : '请重新读取后继续办理，当前选择会保留。'}</p>
    </div>}
    {doc && !info.error && <section className="space-y-6 rounded-2xl border bg-background p-5 shadow-sm sm:p-6">
      <header>
        <h2 className="text-xl font-semibold leading-7 tracking-tight">{doc.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{doc.ticketNo}</p>
        <Button type="button" variant="outline" className="mt-3" disabled={busy} onClick={() => setDetailsOpen(true)}>查看整个工单</Button>
      </header>
      {doc.state === 'expired' && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">工单已变更，请通过最新转派待办办理。</p>}
      {doc.state === 'completed' && <div className="space-y-2">
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">调试服务商已回填为 {doc.assigneeName}。</p>
        <p className="text-sm">本次调试交底资料：{briefingFile(doc.debugProjectList, doc.debugProjectListUrl) || '历史转派未记录资料快照'}</p>
        {doc.executionUrl && <label className="block space-y-1 text-sm">
          <span>执行工单链接（可转交调试服务商）</span>
          <Input type="url" value={doc.executionUrl} readOnly
            onFocus={event => event.target.select()} />
        </label>}
      </div>}
      {doc.state === 'pending' && <dl className="grid grid-cols-1 gap-x-6 gap-y-3 border-y py-5 text-sm sm:grid-cols-[9rem_minmax(0,1fr)]">
        <dt className="font-medium text-muted-foreground">服务地址</dt>
        <dd className="min-w-0 break-all text-foreground">{doc.serviceAddress || '未填写'}</dd>
        <dt className="font-medium text-muted-foreground">调试要求</dt>
        <dd className="min-w-0 whitespace-pre-wrap text-foreground">{doc.debugRequirement || '未填写'}</dd>
        <dt className="font-medium text-muted-foreground">当前调试交底资料</dt>
        <dd className="min-w-0 whitespace-pre-wrap break-all text-foreground">{briefingFile(doc.debugProjectList, doc.debugProjectListUrl) || '暂无资料'}</dd>
      </dl>}
      {doc.state === 'pending' && <form className="space-y-5" onSubmit={event => {
        event.preventDefault();
        if (canSubmit) submit.mutate({ staffId, revision: doc.revision, debugProjectListId: selectedProjectListId });
      }}>
        <label className="block space-y-2 text-sm">
          <span className="font-medium">新的外部调试服务商 <em className="ml-1 not-italic font-normal text-red-600">（必填）</em></span>
          <SearchableOptionSelect
            ariaLabel="新的外部调试服务商"
            placeholder="请选择"
            value={staffId}
            onChange={setStaffId}
            options={doc.options}
            disabled={busy}
          />
        </label>
        <label className="block space-y-2 text-sm">
          <span className="font-medium">调试交底资料（必填）</span>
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
        {doc.briefingReselectRequired && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          当前历史资料不在有效调试目录中，请重新选择调试交底资料。
        </p>}
        {!doc.projectListOptions.length && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">暂无有效调试交底资料，暂不能回填。</p>}
        {selectedFile && <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">已选资料：{briefingFile(selectedFile.name, selectedFile.url)}</p>}
        <Button className="h-11 w-full rounded-lg px-5 text-sm font-medium sm:w-auto" type="submit" disabled={!canSubmit}>确认回填</Button>
        {submit.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{getErrorMessage(submit.error, '外部调试转派回填失败')}</p>}
      </form>}
    </section>}
    </div>
    <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
      <DialogContent className="max-h-[88dvh] overflow-y-auto sm:max-w-5xl">
        <DialogHeader><DialogTitle>工单完整信息</DialogTitle></DialogHeader>
        {details.isLoading ? <p>正在读取工单完整信息…</p> : details.isError ? <div className="space-y-2"><p role="alert">{getErrorMessage(details.error, '工单完整信息读取失败')}</p><Button type="button" variant="outline" onClick={() => void details.refetch()}>重试读取</Button></div> : details.data ? <ProviderAssignmentDetails data={{ document: details.data.document, ticketNo: details.data.ticketNo, title: details.data.title, createdAt: details.data.createdAt, contractName: null, salesName: null, people: [] }} /> : null}
      </DialogContent>
    </Dialog>
  </main>;
}
