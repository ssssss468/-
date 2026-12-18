import './legacy/pages/m/mobile.css';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { DebuggingDocument } from '@shared/delivery-source/debugging-execution';
import DebuggingExecutionPanel from './legacy/pages/m/components/DebuggingExecutionPanel';
import { Button } from '@client/src/components/ui/button';
import { Textarea } from '@client/src/components/ui/textarea';
import { toast } from 'sonner';
import { getErrorMessage } from './legacy/utils/api-error';

interface ReviewInfo {
  ticket: { id: string; ticketNo: string; title: string; currentNode: string; status: string };
  execution: DebuggingDocument;
  revision: number;
  canReview: boolean;
}

const reviewLabel = (result?: string | null) =>
  result === 'approved' ? '通过' : result === 'returned' ? '不通过' : '待审核';

export default function DebuggingReviewPage() {
  const { id } = useParams();
  const cache = useQueryClient();
  const url = '/api/delivery-migrated/debugging/tickets/' + id + '/review';
  const query = useQuery({
    queryKey: ['debugging-review', id],
    queryFn: async () => (await http.get<ReviewInfo>(url)).data,
    retry: false,
    refetchOnWindowFocus: 'always',
  });
  if (query.isLoading) return <p className="p-6">正在读取调试执行工单…</p>;
  if (!query.data) return <p className="p-6">{getErrorMessage(query.error, '无权查看调试审核')}</p>;
  const doc = query.data;
  const state = doc.execution.state;
  const savedResult = state.reviewResult ?? '';
  return (
    <main className="delivery-mobile delivery-review mx-auto max-w-4xl space-y-5 p-4">
      <h1 className="text-xl font-semibold">调试执行工单审核</h1>
      <p>{doc.ticket.ticketNo} · {doc.ticket.title}</p>
      <ReviewForm
        key={`${id}:${doc.revision}`}
        canReview={doc.canReview}
        savedResult={savedResult}
        savedReason={savedResult ? state.reviewNote : ''}
        reviewAt={state.reviewAt}
        reviewHistory={state.reviewHistory}
        revision={doc.revision}
        url={url}
      />
      <DebuggingExecutionPanel
        ticketId={doc.ticket.id}
        readOnly
        reviewAccess
        beforeHistory={<p className="text-sm text-muted-foreground">调试执行资料（只读）</p>}
      />
    </main>
  );
}

function ReviewForm({ canReview, savedResult, savedReason, reviewAt, reviewHistory, revision, url }: {
  canReview: boolean;
  savedResult: string;
  savedReason: string;
  reviewAt: string | null;
  reviewHistory: NonNullable<DebuggingDocument['state']['reviewHistory']>;
  revision: number;
  url: string;
}) {
  const cache = useQueryClient();
  const [result, setResult] = useState(savedResult);
  const [reason, setReason] = useState(savedReason);
  const changed = result !== savedResult || reason.trim() !== savedReason.trim();
  const action = useMutation({
    mutationFn: async () => (await http.post<ReviewInfo>(url, {
      revision, approve: result === 'approved', reason,
    })).data,
    onSuccess: async data => {
      cache.setQueryData(['debugging-review', data.ticket.id], data);
      await Promise.all(['debugging-execution', 'my-work', 'ticket', 'tickets'].map(key =>
        cache.invalidateQueries({ queryKey: [key] })));
      toast.success(savedResult ? '审核结果已更新' : '审核结果已提交');
    },
    onError: e => toast.error(getErrorMessage(e, '审核保存失败，修改内容已保留')),
  });
  return (
    <section aria-label="调试审核结果" className="space-y-3 rounded border bg-background p-4">
      <h2 className="font-semibold">调试审核</h2>
      <p>当前审核结果：{reviewLabel(savedResult || null)}</p>
      {reviewAt && <p className="text-sm text-muted-foreground">
        最近审核时间：{new Date(reviewAt).toLocaleString('zh-CN', { hour12: false })}
      </p>}
      {!canReview && <p className="text-sm text-muted-foreground">当前无待审核资料，审核结果以工单记录为准。</p>}
      <label className="block space-y-2">
        <span>审核结果</span>
        <select aria-label="审核结果" className="block min-h-11 w-full rounded border bg-background p-2"
          value={result} disabled={!canReview || action.isPending}
          onChange={e => setResult(e.target.value)}>
          <option value="" disabled={!!savedResult}>请选择</option>
          <option value="approved">通过</option>
          <option value="returned">不通过</option>
        </select>
      </label>
      <label className="block space-y-2">
        <span>{result === 'returned' ? '不通过原因（必填）' : '审核说明（选填）'}</span>
        <Textarea aria-label={result === 'returned' ? '不通过原因' : '审核说明'} value={reason} maxLength={4000}
          disabled={!canReview || action.isPending} onChange={e => setReason(e.target.value)} />
      </label>
      <Button disabled={!canReview || action.isPending || !changed || !result || (result === 'returned' && !reason.trim())}
        onClick={() => action.mutate()}>
        {action.isPending ? '正在保存…' : savedResult ? '保存审核结果' : '提交审核结果'}
      </Button>
      {!!reviewHistory.length && (
        <details className="border-t pt-3">
          <summary className="cursor-pointer text-sm">审核变更记录（{reviewHistory.length}）</summary>
          <ul className="mt-3 space-y-3 text-sm">
            {reviewHistory.map((entry, index) => (
              <li key={`${entry.changedAt}:${index}`} className="space-y-1 border-b pb-3">
                <p>{new Date(entry.changedAt).toLocaleString('zh-CN', { hour12: false })} · {reviewLabel(entry.previousResult)} → {reviewLabel(entry.result)}</p>
                {entry.reason && <p className="whitespace-pre-wrap">{entry.reason}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
