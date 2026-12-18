import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { X } from 'lucide-react';
import { SearchableOptionSelect } from '@client/src/delivery/SearchableOptionSelect';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import type { ExternalDebugTransferDocument, ExternalDebugTransferInput, ExternalDebugTransferResult } from '@shared/delivery-source/debugging-transfer';
import type { DeliveryFieldDocument } from '@shared/delivery-source/delivery-fields';
import { briefingFile } from './BriefingFile';
import ProviderAssignmentDetails from './ProviderAssignmentDetails';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@client/src/components/ui/dialog';
import {
  BaseCombobox,
  BaseComboboxItem,
  ItemPill,
} from '@client/src/components/business-ui/entity-combobox';

export default function DebuggingTransferPage() {
  const { id, requestId } = useParams<{ id: string; requestId: string }>();
  return <DebuggingTransferContent key={id + ':' + requestId} id={id} requestId={requestId} />;
}

function DebuggingTransferContent({ id, requestId }: { id?: string; requestId?: string }) {
  const [staffId, setStaffId] = useState('');
  const [projectListIds, setProjectListIds] = useState<string[] | null>(null);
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
          selectedDebugProjectListIds: [], briefingReselectRequired: false,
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
  const selectedProjectListIds = projectListIds ?? doc?.selectedDebugProjectListIds ?? [];
  const selectedFiles = (doc?.projectListOptions ?? []).filter(file => selectedProjectListIds.includes(file.id));
  const busy = info.isFetching || submit.isPending;
  const canSubmit = !!doc?.options.some(person => person.id === staffId) && selectedProjectListIds.length > 0 && !busy;
  const projectListItem = (file: { id: string; name: string }) => ({ id: file.id, name: file.name });
  const projectListFetcher = async (keyword: string) => {
    const items = doc?.projectListOptions ?? [];
    const kw = keyword.trim().toLowerCase();
    return { items: [...(kw ? items.filter(file => file.name.toLowerCase().includes(kw)) : items)] };
  };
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
        <div className="space-y-1 text-sm">
          <span>本次调试交底资料：</span>
          {doc.debugProjectListItems.length ? (
            <ul className="space-y-1">
              {doc.debugProjectListItems.map((file, index) => <li key={index}>{briefingFile(file.name, file.url)}</li>)}
            </ul>
          ) : <span>{briefingFile(doc.debugProjectList, doc.debugProjectListUrl) || '历史转派未记录资料快照'}</span>}
        </div>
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
        <dd className="min-w-0 space-y-1 whitespace-pre-wrap break-all text-foreground">
          {doc.debugProjectListItems.length
            ? doc.debugProjectListItems.map((file, index) => <div key={index}>{briefingFile(file.name, file.url)}</div>)
            : (briefingFile(doc.debugProjectList, doc.debugProjectListUrl) || '暂无资料')}
        </dd>
      </dl>}
      {doc.state === 'pending' && <form className="space-y-5" onSubmit={event => {
        event.preventDefault();
        if (canSubmit) submit.mutate({ staffId, revision: doc.revision, debugProjectListIds: selectedProjectListIds });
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
        <div className="space-y-2 text-sm">
          <span className="font-medium">调试交底资料（必填，可多选）</span>
          <BaseCombobox
            triggerType="search"
            className="w-full min-w-0"
            classNames={{ trigger: 'min-h-11 sm:min-h-9', popover: 'w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)]', listItem: 'min-h-11 whitespace-normal [overflow-wrap:anywhere]' }}
            fetchFn={projectListFetcher}
            fetchEmpty
            multiple
            value={selectedProjectListIds.map(id => ({ id, name: doc?.projectListOptions.find(file => file.id === id)?.name ?? id }))}
            getItemValue={projectListItem}
            renderItem={(file, isSelected, className) => (
              <BaseComboboxItem item={file} getItemValue={projectListItem} isSelected={isSelected} className={className}>
                {file.name}
              </BaseComboboxItem>
            )}
            renderTag={(value, onClose, tagDisabled) => (
              <ItemPill
                label={value.name}
                disabled={tagDisabled}
                suffix={tagDisabled ? null : (
                  <button
                    type="button"
                    aria-label={'清除' + value.name}
                    className="ml-1 rounded-sm opacity-70 transition-opacity hover:opacity-100"
                    onClick={(event) => onClose(value, event)}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              />
            )}
            placeholder="请选择或输入名称搜索调试交底资料"
            searchPlaceholder="输入资料名称搜索"
            emptyText={doc?.projectListOptions.length ? '没有匹配资料' : '暂无有效调试交底资料'}
            disabled={busy}
            onChange={(next) => {
              const values = Array.isArray(next) ? next : next ? [next] : [];
              setProjectListIds(values.map(item => item.id));
            }}
          />
        </div>
        {doc.briefingReselectRequired && <p role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          当前历史资料不在有效调试目录中，请重新选择调试交底资料。
        </p>}
        {!doc.projectListOptions.length && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">暂无有效调试交底资料，暂不能回填。</p>}
        {selectedFiles.length > 0 && (
          <ul className="space-y-1 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
            <li>已选资料：</li>
            {selectedFiles.map(file => <li key={file.id}>{briefingFile(file.name, file.url)}</li>)}
          </ul>
        )}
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
