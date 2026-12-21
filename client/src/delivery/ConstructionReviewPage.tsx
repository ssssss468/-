import './legacy/pages/m/mobile.css';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { ConstructionDocument, TicketDetail } from '@shared/delivery-source/api.interface';
import ConstructionExecutionPanel from './legacy/pages/ticket-detail/ConstructionExecutionPanel';
import { Button } from '@client/src/components/ui/button';
import { Textarea } from '@client/src/components/ui/textarea';
import { toast } from 'sonner';
import { getErrorMessage } from './legacy/utils/api-error';
import { ChevronDown } from 'lucide-react';

interface ReviewInfo {
  ticket: TicketDetail;
  execution: ConstructionDocument;
  revision: number;
  canReview: boolean;
  canChangeResult?: boolean;
  reviewMode?: 'initial' | 'amend' | 'unavailable';
  reviewBlockReason?: string;
}

const reviewLabel = (result?: string) => result === 'approved' ? '通过' : result === 'rejected' ? '不通过' : '待审核';

function ReviewForm({ document, url }: { document: ReviewInfo; url: string }) {
  const cache = useQueryClient();
  const current = document.execution.state.review;
  const savedResult = current?.result === 'pending' ? '' : current?.result ?? '';
  const [result, setResult] = useState<string>(savedResult);
  const [reason, setReason] = useState(current?.reason ?? '');
  const canChangeResult = document.canChangeResult ?? document.canReview;
  const awaitingSubmission = !document.canReview && !document.execution.state.submittedAt
    && !document.execution.state.submissions.length && (!current || current.result === 'pending');
  const blockReason = awaitingSubmission ? '施工任务未提交，无法审核'
    : document.reviewBlockReason || '当前无法审核，请刷新后重试';
  const statusLabel = awaitingSubmission ? '待施工提交' : reviewLabel(current?.result);
  const changed = result !== savedResult || reason.trim() !== (current?.reason ?? '').trim();
  const action = useMutation({
    mutationFn: async () => (await http.post<ReviewInfo>(url, {
      revision: document.revision, approve: result === 'approved', reason,
    })).data,
    onSuccess: async data => {
      cache.setQueryData(['construction-review', document.ticket.id], data);
      await Promise.all(['construction-execution', 'my-work', 'ticket', 'tickets'].map(key =>
        cache.invalidateQueries({ queryKey: [key] })));
      toast.success(savedResult ? '审核结果已更新' : '审核结果已提交');
    },
    onError: error => toast.error(getErrorMessage(error, '审核保存失败，修改内容已保留')),
  });
  return <section aria-label="施工审核结果" className="construction-review-card space-y-3">
    <div className="construction-review-card-head">
      <div className="min-w-0 space-y-1">
        <h2 className="font-semibold">施工审核</h2>
        <p className="text-sm text-muted-foreground">当前审核结果：{statusLabel}</p>
      </div>
      <span className={'construction-review-status ' + (current?.result === 'approved' ? 'approved' : current?.result === 'rejected' ? 'rejected' : 'pending')}>
        {statusLabel}
      </span>
    </div>
    {current?.at && <p className="text-sm text-muted-foreground">
      最近审核时间：{new Date(current.at).toLocaleString('zh-CN', { hour12: false })}
    </p>}
    {(awaitingSubmission || document.reviewBlockReason) && <p role="status" className="text-sm text-muted-foreground">{blockReason}</p>}
    <label className="block space-y-2">
      <span>审核结果</span>
      {!document.canReview ? <Button aria-label="审核结果" variant="outline"
        className="min-h-11 w-full justify-between bg-background px-3 font-normal"
        disabled={action.isPending} onClick={() => toast.warning(blockReason)}>
        {savedResult ? reviewLabel(savedResult) : '请选择'}
        <ChevronDown aria-hidden="true" className="size-4 opacity-50" />
      </Button> : <select aria-label="审核结果" className="block min-h-11 w-full rounded border bg-background p-2"
        value={result} disabled={action.isPending}
        onChange={event => setResult(event.target.value)}>
        <option value="" disabled={!!savedResult}>请选择</option>
        <option value="approved" disabled={!canChangeResult && savedResult !== 'approved'}>通过</option>
        <option value="rejected" disabled={!canChangeResult && savedResult !== 'rejected'}>不通过</option>
      </select>}
    </label>
    <label className="block space-y-2">
      <span>{result === 'rejected' ? '不通过原因（必填）' : '审核说明（选填）'}</span>
      <Textarea aria-label={result === 'rejected' ? '不通过原因' : '审核说明'} value={reason} maxLength={4000}
        disabled={!document.canReview || action.isPending} onChange={event => setReason(event.target.value)} />
    </label>
    <Button disabled={action.isPending || (document.canReview && (!changed || !result || (result === 'rejected' && !reason.trim())))}
      onClick={() => {
        if (!document.canReview) {
          toast.warning(blockReason);
          return;
        }
        action.mutate();
      }}>
      {action.isPending ? '正在保存…' : savedResult ? '保存审核结果' : '提交审核结果'}
    </Button>
    {!!document.execution.state.reviewHistory?.length && <details className="border-t pt-3">
      <summary className="cursor-pointer text-sm">审核变更记录（{document.execution.state.reviewHistory.length}）</summary>
      <ul className="mt-3 space-y-3 text-sm">
        {document.execution.state.reviewHistory.map((entry, index) => <li key={`${entry.changedAt}:${index}`} className="space-y-1 border-b pb-3">
          <p>{new Date(entry.changedAt).toLocaleString('zh-CN', { hour12: false })} · {reviewLabel(entry.previous?.result)} → {reviewLabel(entry.next.result)}</p>
          {entry.next.reason && <p className="whitespace-pre-wrap">{entry.next.reason}</p>}
        </li>)}
      </ul>
    </details>}
  </section>;
}

export default function ConstructionReviewPage() {
  const { id } = useParams();
  const url = '/api/delivery-migrated/construction/tickets/' + id + '/review';
  const query = useQuery({
    queryKey: ['construction-review', id],
    queryFn: async () => (await http.get<ReviewInfo>(url)).data,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnMount: 'always',
  });
  if (query.isLoading) return <p className="p-6">正在读取施工执行工单…</p>;
  if (query.isError || !query.data) return <div role="alert" className="space-y-3 p-6">
    <p>{getErrorMessage(query.error, '无权查看施工审核')}</p>
    <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>重新加载</Button>
  </div>;
  const document = query.data;
  return <main className="delivery-mobile delivery-review mx-auto max-w-4xl space-y-5 p-4">
    <header className="delivery-review-header">
      <p className="text-sm text-muted-foreground">施工执行工单审核</p>
      <h1 className="text-xl font-semibold">{document.ticket.title}</h1>
      <p className="text-sm text-muted-foreground">{document.ticket.ticketNo}</p>
    </header>
    <ConstructionExecutionPanel ticket={document.ticket} readOnly reviewAccess
      beforeContent={<ReviewForm key={`${id}:${document.revision}`} document={document} url={url} />} />
  </main>;
}
