import './mobile.css';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { CustomerAcceptanceView, ConstructionCustomerEvaluation } from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { Textarea } from '@client/src/components/ui/textarea';
import { Input } from '@client/src/components/ui/input';

export default function ConstructionAcceptancePage() {
  const { id, token } = useParams(),
    url = `/api/delivery-migrated/construction-customer/${id}/${token}`;
  const [evaluation, setEvaluation] = useState<ConstructionCustomerEvaluation>({ comment: '', acceptanceNormal: '', acceptor: '', acceptanceAt: '', acceptanceResult: '', handoverNote: '', acceptanceMinutes: '' });
  const query = useQuery({
    queryKey: ['construction-customer', id, token],
    queryFn: async () =>
      (await axiosForBackend<CustomerAcceptanceView>({ url, method: 'GET' })).data,
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: current => current.state.data?.receivedAt ? false : 10000,
  });
  const mutation = useMutation({
    mutationFn: async () =>
      (await axiosForBackend<CustomerAcceptanceView>({ url, method: 'POST', data: evaluation })).data,
    retry: false,
    onSuccess: () => void query.refetch(),
  });
  return (
    <main className="delivery-mobile mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-lg font-semibold">施工客户评价</h1>
      {query.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : query.data ? (
        <>
          <p>工单号：{query.data.ticketNo}</p>
          <p>项目名称：{query.data.projectName ?? '—'}</p>
          {query.data.receivedAt ? (
            <div className="space-y-2"><p>施工客户评价已提交</p><p>提交时间：{new Date(query.data.receivedAt).toLocaleString()}</p>
              {query.data.evaluation?.comment && <p>评价意见 {query.data.evaluation.comment}</p>}
              {query.data.evaluation?.acceptor && <p>验收人 {query.data.evaluation.acceptor}</p>}
              {query.data.evaluation?.acceptanceNormal && <p>是否验收正常 {query.data.evaluation.acceptanceNormal}</p>}
              {query.data.evaluation?.acceptanceAt && <p>验收时间 {new Date(query.data.evaluation.acceptanceAt).toLocaleString()}</p>}
              {query.data.evaluation?.acceptanceResult && <p>验收结果 {query.data.evaluation.acceptanceResult}</p>}
              {query.data.evaluation?.handoverNote && <p>移交内容说明 {query.data.evaluation.handoverNote}</p>}
              {query.data.evaluation?.acceptanceMinutes && <p>客户评价时长 {query.data.evaluation.acceptanceMinutes} 分钟</p>}
            </div>
          ) : (
            <form className="space-y-4" onSubmit={event => { event.preventDefault(); mutation.mutate(); }}>
              <label className="block space-y-2"><span>评价意见（选填）</span>
                <Textarea aria-label="评价意见" maxLength={4000} disabled={mutation.isPending || query.data.ready === false} value={evaluation.comment} onChange={event => setEvaluation(value => ({...value, comment: event.target.value}))}/>
              </label>
              {query.data.includesAcceptance && <>
                <p className="text-sm text-muted-foreground">本单无需调试，按我方模板一并确认验收信息。</p>
                <label className="block space-y-2"><span>是否验收正常</span>
                  <select aria-label="是否验收正常" className="h-10 w-full rounded-md border bg-background px-3" required disabled={mutation.isPending || query.data.ready === false} value={evaluation.acceptanceNormal} onChange={event => setEvaluation(value => ({...value, acceptanceNormal: event.target.value as ConstructionCustomerEvaluation['acceptanceNormal']}))}>
                    <option value="">请选择</option><option value="是">是</option><option value="否">否</option>
                  </select>
                </label>
                <label className="block space-y-2"><span>验收人</span><Input aria-label="验收人" required maxLength={255} disabled={mutation.isPending || query.data.ready === false} value={evaluation.acceptor} onChange={event => setEvaluation(value => ({...value, acceptor: event.target.value}))}/></label>
                <label className="block space-y-2"><span>验收时间</span><Input aria-label="验收时间" type="datetime-local" required disabled={mutation.isPending || query.data.ready === false} value={evaluation.acceptanceAt} onChange={event => setEvaluation(value => ({...value, acceptanceAt: event.target.value}))}/></label>
                <label className="block space-y-2"><span>验收结果</span><Textarea aria-label="验收结果" required maxLength={4000} disabled={mutation.isPending || query.data.ready === false} value={evaluation.acceptanceResult} onChange={event => setEvaluation(value => ({...value, acceptanceResult: event.target.value}))}/></label>
                <label className="block space-y-2"><span>移交内容说明</span><Textarea aria-label="移交内容说明" required maxLength={4000} disabled={mutation.isPending || query.data.ready === false} value={evaluation.handoverNote} onChange={event => setEvaluation(value => ({...value, handoverNote: event.target.value}))}/></label>
                <label className="block space-y-2"><span>客户评价时长（分钟）</span><Input aria-label="客户评价时长（分钟）" type="number" required min="0.01" step="any" disabled={mutation.isPending || query.data.ready === false} value={evaluation.acceptanceMinutes} onChange={event => setEvaluation(value => ({...value, acceptanceMinutes: event.target.value}))}/></label>
              </>}
              <Button type="submit" disabled={mutation.isPending||query.data.ready===false}>
                {mutation.isPending ? '正在提交…' : query.data.ready===false?'待施工提交并审核通过后评价':'确认并提交客户评价'}
              </Button>
            </form>
          )}
        </>
      ) : (
        <p className="text-sm text-destructive">{getErrorMessage(query.error, '验收链接无效')}</p>
      )}
      {mutation.isError ? (
        <p className="text-sm text-destructive">
          {getErrorMessage(mutation.error, '提交失败，请重试')}
        </p>
      ) : null}
    </main>
  );
}
