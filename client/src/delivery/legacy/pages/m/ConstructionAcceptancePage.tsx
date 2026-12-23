import './mobile.css';
import { useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { CustomerAcceptanceView, CustomerSubmittedEvaluation, ConstructionCustomerEvaluation } from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { Textarea } from '@client/src/components/ui/textarea';
import { Input } from '@client/src/components/ui/input';
import CustomerEvaluationGate, {
  isUnauthorizedError,
  type CustomerEvaluationSession,
} from './CustomerEvaluationGate';
import CustomerSubmittedNotice from './CustomerSubmittedNotice';

const CONSTRUCTION_RATINGS = [
  ['qualityRating', '施工质量'],
  ['serviceRating', '安装服务星级评价'],
  ['efficiencyRating', '施工效率星级评价'],
] as const;

function ConstructionSubmittedDetails({ view }: { view: CustomerAcceptanceView }) {
  const submitted = view.evaluation;
  return (
    <div className="space-y-2">
      <CustomerSubmittedNotice />
      <p>施工客户评价已提交</p>
      <p>提交时间：{view.receivedAt ? new Date(view.receivedAt).toLocaleString() : '—'}</p>
      {submitted?.contactName && <p>客户联系人：{submitted.contactName}</p>}
      {submitted?.contactPhone && <p>联系电话：{submitted.contactPhone}</p>}
      {submitted?.submitterAccount && <p>提交账户：{submitted.submitterAccount}</p>}
      {submitted?.submitterPhone && <p>提交手机号：{submitted.submitterPhone}</p>}
      {submitted?.submitterLoginProvider && <p>登录来源：{submitted.submitterLoginProvider}</p>}
      {CONSTRUCTION_RATINGS.map(([key, label]) =>
        submitted?.[key] ? <p key={key}>{label}：{submitted[key]} 星</p> : null,
      )}
      {submitted?.comment && <p className="break-words">评价意见：{submitted.comment}</p>}
      {submitted?.additionalComment && <p className="break-words">其他反馈：{submitted.additionalComment}</p>}
      {submitted?.acceptor && <p>验收人：{submitted.acceptor}</p>}
      {submitted?.acceptanceNormal && <p>是否验收正常：{submitted.acceptanceNormal}</p>}
      {submitted?.acceptanceAt && <p>验收时间：{new Date(submitted.acceptanceAt).toLocaleString()}</p>}
      {submitted?.acceptanceResult && <p className="break-words">验收结果：{submitted.acceptanceResult}</p>}
      {submitted?.handoverNote && <p className="break-words">移交内容说明：{submitted.handoverNote}</p>}
      {submitted?.acceptanceMinutes && <p>客户评价时长：{submitted.acceptanceMinutes} 分钟</p>}
      {submitted?.evaluationDate && <p>验收日期：{submitted.evaluationDate}</p>}
      {submitted?.signatureData && <p>电子签名：已签名</p>}
    </div>
  );
}

interface ConstructionAcceptanceContentProps {
  id: string;
  token: string;
  session: CustomerEvaluationSession;
  onExpired: () => void;
}

function ConstructionAcceptanceContent({ id, token, session, onExpired }: ConstructionAcceptanceContentProps) {
  const url = `/api/employee-auth/customer-eval/construction/${id}/${token}`;
  const [evaluation, setEvaluation] = useState<ConstructionCustomerEvaluation>({ submitterAccount: session.phone, submitterPhone: session.phone, submitterLoginProvider: '手机号验证码登录', contactName: '', contactPhone: session.phone, qualityRating: null, serviceRating: null, efficiencyRating: null, comment: '', additionalComment: '', signatureData: '', evaluationDate: new Date().toISOString().slice(0, 10), acceptanceNormal: '', acceptor: '', acceptanceAt: '', acceptanceResult: '', handoverNote: '', acceptanceMinutes: '' });
  const signatureCanvas = useRef<HTMLCanvasElement>(null);
  const [signatureDrawn, setSignatureDrawn] = useState(false);
  const drawing = useRef(false);
  const setRating = (key: 'qualityRating' | 'serviceRating' | 'efficiencyRating', rating: number) => setEvaluation(value => ({ ...value, [key]: rating }));
  const captureSignature = () => signatureCanvas.current?.toDataURL('image/png') ?? '';
  const query = useQuery({
    queryKey: ['construction-customer', id, token],
    queryFn: async () => {
      try {
        return (await axiosForBackend<CustomerAcceptanceView>({ url, method: 'GET', params: { auth: session.auth }, meta: { autoJumpToLogin: false } })).data;
      } catch (error) {
        if (isUnauthorizedError(error)) onExpired();
        throw error;
      }
    },
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: current => current.state.data?.receivedAt ? false : 10000,
  });
  const mutation = useMutation({
    mutationFn: async (body: ConstructionCustomerEvaluation) =>
      (await axiosForBackend<CustomerAcceptanceView>({ url, method: 'POST', data: body, params: { auth: session.auth }, meta: { autoJumpToLogin: false } })).data,
    retry: false,
    onSuccess: () => void query.refetch(),
    onError: error => {
      if (isUnauthorizedError(error)) onExpired();
    },
  });
  const view = mutation.data ?? query.data;
  const receivedAt = view?.receivedAt;
  return (
    <main className="delivery-mobile mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-lg font-semibold">施工客户评价</h1>
      {query.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : view ? (
        <>
          <p>项目名称：{view.projectName ?? '—'}</p>
          {receivedAt ? (
            <ConstructionSubmittedDetails view={view} />
          ) : (
            <form className="space-y-4" onSubmit={event => { event.preventDefault(); if (mutation.isPending || mutation.isSuccess) return; const signatureData = captureSignature(); if (!evaluation.contactName.trim() || !signatureDrawn || !signatureData) return; mutation.mutate({...evaluation, contactPhone: session.phone, signatureData}); }}>
              <section className="space-y-3 rounded-xl border bg-muted/20 p-4"><h2 className="font-semibold">基本信息</h2><p>项目名称：{query.data.projectName ?? '—'}</p><p>项目地址：{query.data.serviceAddress ?? '—'}</p><label className="block space-y-2"><span>客户联系人 *</span><Input required maxLength={255} placeholder="请输入联系人姓名" value={evaluation.contactName} onChange={event => setEvaluation(value => ({...value, contactName: event.target.value}))}/></label><label className="block space-y-2"><span>联系电话（登录手机号）</span><Input aria-label="登录手机号" readOnly maxLength={50} value={session.phone}/></label></section>
              <section className="space-y-3 rounded-xl border bg-muted/20 p-4"><h2 className="font-semibold">施工质量评价（可选）</h2>{([['qualityRating','施工质量'],['serviceRating','安装服务星级评价'],['efficiencyRating','施工效率星级评价']] as const).map(([key,label]) => <label key={key} className="block space-y-1"><span>{label} {evaluation[key] ? `${evaluation[key]} 星` : '未选择'}</span><span className="flex gap-2" role="radiogroup" aria-label={label}>{[1,2,3,4,5].map(rating => <button key={rating} type="button" className="text-3xl leading-none" aria-label={`${rating}星`} aria-pressed={evaluation[key]===rating} onClick={() => setRating(key, rating)}>{evaluation[key] !== null && rating <= evaluation[key] ? '★' : '☆'}</button>)}</span></label>)}</section>
              <label className="block space-y-2"><span>评价意见（选填）</span>
                <Textarea aria-label="评价意见" maxLength={4000} disabled={mutation.isPending || query.data.ready === false} value={evaluation.comment} onChange={event => setEvaluation(value => ({...value, comment: event.target.value}))}/>
              </label>
              <label className="block space-y-2"><span>其他想要反馈或说明的情况（可选）</span><Textarea maxLength={4000} value={evaluation.additionalComment} onChange={event => setEvaluation(value => ({...value, additionalComment: event.target.value}))}/></label>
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
              <label className="block space-y-2"><span>验收人电子签名 *</span><canvas ref={signatureCanvas} width={600} height={220} className="h-44 w-full touch-none rounded-lg border border-dashed bg-white" onPointerDown={event => { drawing.current=true; setSignatureDrawn(true); event.currentTarget.setPointerCapture(event.pointerId); const box=event.currentTarget.getBoundingClientRect(),ctx=event.currentTarget.getContext('2d'); ctx?.beginPath(); ctx?.moveTo((event.clientX-box.left)*event.currentTarget.width/box.width,(event.clientY-box.top)*event.currentTarget.height/box.height); }} onPointerMove={event => { if(!drawing.current)return; const box=event.currentTarget.getBoundingClientRect(),ctx=event.currentTarget.getContext('2d'); if(ctx){ctx.lineWidth=3;ctx.strokeStyle='#172b4d';ctx.lineTo((event.clientX-box.left)*event.currentTarget.width/box.width,(event.clientY-box.top)*event.currentTarget.height/box.height);ctx.stroke();}}} onPointerUp={() => {drawing.current=false;}} onPointerCancel={() => {drawing.current=false;}}/><Button type="button" variant="outline" onClick={() => { signatureCanvas.current?.getContext('2d')?.clearRect(0,0,600,220); setSignatureDrawn(false); }}>清除签名</Button></label>
              <label className="block space-y-2"><span>验收日期 *</span><Input type="date" required value={evaluation.evaluationDate} onChange={event => setEvaluation(value => ({...value, evaluationDate: event.target.value}))}/></label>
              <Button type="submit" disabled={mutation.isPending||mutation.isSuccess||view.ready===false||!evaluation.contactName.trim()}>
                {mutation.isPending ? '正在提交…' : view.ready===false?'待施工提交并审核通过后评价':'确认并提交客户评价'}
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

export default function ConstructionAcceptancePage() {
  const { id = '', token = '' } = useParams();
  const submittedQuery = useQuery({
    queryKey: ['construction-customer-submitted', id, token],
    queryFn: async () =>
      (await axiosForBackend<CustomerSubmittedEvaluation>({
        url: `/api/employee-auth/customer-eval/construction/${id}/${token}/submitted`,
        method: 'GET',
        meta: { autoJumpToLogin: false },
      })).data,
    retry: false,
  });
  if (submittedQuery.isLoading) {
    return (
      <main className="delivery-mobile mx-auto max-w-md space-y-4 p-6">
        <h1 className="text-lg font-semibold">施工客户评价</h1>
        <Skeleton className="h-40 w-full" />
      </main>
    );
  }
  if (submittedQuery.isError) {
    return (
      <main className="delivery-mobile mx-auto max-w-md space-y-4 p-6">
        <h1 className="text-lg font-semibold">施工客户评价</h1>
        <p className="text-sm text-destructive">
          {getErrorMessage(submittedQuery.error, '验收链接无效')}
        </p>
      </main>
    );
  }
  if (submittedQuery.data?.submitted && submittedQuery.data.view) {
    return (
      <main className="delivery-mobile mx-auto max-w-md space-y-4 p-6">
        <h1 className="text-lg font-semibold">施工客户评价</h1>
        <p>项目名称：{submittedQuery.data.view.projectName ?? '—'}</p>
        <ConstructionSubmittedDetails view={submittedQuery.data.view} />
      </main>
    );
  }
  return (
    <CustomerEvaluationGate kind="construction" id={id} token={token}>
      {(session, onExpired) => (
        <ConstructionAcceptanceContent id={id} token={token} session={session} onExpired={onExpired} />
      )}
    </CustomerEvaluationGate>
  );
}
