import './mobile.css';
import { useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type { CustomerAcceptanceView, DebuggingCustomerEvaluation } from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { Textarea } from '@client/src/components/ui/textarea';
import { Input } from '@client/src/components/ui/input';

export default function DebuggingAcceptancePage() {
  const { id, token } = useParams(),
    url = `/api/delivery-migrated/debugging/customer/${id}/${token}`;
  const [evaluation, setEvaluation] = useState<DebuggingCustomerEvaluation>({
    submitterAccount: '',
    submitterPhone: '',
    submitterLoginProvider: '',
    contactName: '',
    contactPhone: '',
    qualityRating: null,
    serviceRating: null,
    efficiencyRating: null,
    comment: '',
    additionalComment: '',
    signatureData: '',
    evaluationDate: new Date().toISOString().slice(0, 10),
    acceptanceNormal: '',
    acceptor: '',
    acceptanceAt: '',
    acceptanceResult: '',
    handoverNote: '',
    acceptanceMinutes: '',
  });
  const signatureCanvas = useRef<HTMLCanvasElement>(null);
  const [signatureDrawn, setSignatureDrawn] = useState(false);
  const drawing = useRef(false);
  const setRating = (key: 'qualityRating' | 'serviceRating' | 'efficiencyRating', rating: number) =>
    setEvaluation(value => ({ ...value, [key]: rating }));
  const captureSignature = () => signatureCanvas.current?.toDataURL('image/png') ?? '';
  const query = useQuery({
    queryKey: ['debugging-customer', id, token],
    queryFn: async () => (await axiosForBackend<CustomerAcceptanceView>({ url, method: 'GET' })).data,
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: current => (current.state.data?.receivedAt ? false : 10000),
  });
  const mutation = useMutation({
    mutationFn: async (body: DebuggingCustomerEvaluation) =>
      (await axiosForBackend<CustomerAcceptanceView>({ url, method: 'POST', data: body })).data,
    retry: false,
    onSuccess: () => void query.refetch(),
  });
  return (
    <main className="delivery-mobile mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-lg font-semibold">调试客户评价</h1>
      {query.isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : query.data ? (
        <>
          <p>工单号：{query.data.ticketNo}</p>
          <p>项目名称：{query.data.projectName ?? '—'}</p>
          {query.data.receivedAt ? (
            <div className="space-y-2">
              <p>调试客户评价已提交</p>
              <p>提交时间：{new Date(query.data.receivedAt).toLocaleString()}</p>
              {query.data.evaluation?.contactName && <p>客户联系人 {query.data.evaluation.contactName}</p>}
              {query.data.evaluation?.submitterAccount && <p>提交账户 {query.data.evaluation.submitterAccount}</p>}
              {query.data.evaluation?.submitterPhone && <p>提交手机号 {query.data.evaluation.submitterPhone}</p>}
              {query.data.evaluation?.submitterLoginProvider && <p>登录来源 {query.data.evaluation.submitterLoginProvider}</p>}
              {query.data.evaluation?.comment && <p>评价意见 {query.data.evaluation.comment}</p>}
              {query.data.evaluation?.additionalComment && <p>其他反馈 {query.data.evaluation.additionalComment}</p>}
            </div>
          ) : (
            <form
              className="space-y-4"
              onSubmit={event => {
                event.preventDefault();
                const signatureData = captureSignature();
                if (!evaluation.contactName.trim() || !signatureDrawn || !signatureData) return;
                mutation.mutate({ ...evaluation, signatureData });
              }}
            >
              <section className="space-y-3 rounded-xl border bg-muted/20 p-4">
                <h2 className="font-semibold">基本信息</h2>
                <p>项目名称：{query.data.projectName ?? '—'}</p>
                <p>工单编号：{query.data.ticketNo}</p>
                <p>项目地址：{query.data.serviceAddress ?? '—'}</p>
                <label className="block space-y-2">
                  <span>客户联系人 *</span>
                  <Input
                    required
                    maxLength={255}
                    placeholder="请输入联系人姓名"
                    value={evaluation.contactName}
                    onChange={event => setEvaluation(value => ({ ...value, contactName: event.target.value }))}
                  />
                </label>
                <label className="block space-y-2">
                  <span>联系电话</span>
                  <Input
                    maxLength={50}
                    placeholder="手机号码"
                    value={evaluation.contactPhone}
                    onChange={event => setEvaluation(value => ({ ...value, contactPhone: event.target.value }))}
                  />
                </label>
              </section>
              <section className="space-y-3 rounded-xl border bg-muted/20 p-4">
                <h2 className="font-semibold">调试服务评价（可选）</h2>
                {(
                  [
                    ['qualityRating', '调试质量'],
                    ['serviceRating', '调试服务星级评价'],
                    ['efficiencyRating', '调试效率星级评价'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="block space-y-1">
                    <span>
                      {label} {evaluation[key] ? `${evaluation[key]} 星` : '未选择'}
                    </span>
                    <span className="flex gap-2" role="radiogroup" aria-label={label}>
                      {[1, 2, 3, 4, 5].map(rating => (
                        <button
                          key={rating}
                          type="button"
                          className="text-3xl leading-none"
                          aria-label={`${rating}星`}
                          aria-pressed={evaluation[key] === rating}
                          onClick={() => setRating(key, rating)}
                        >
                          {evaluation[key] !== null && rating <= evaluation[key] ? '★' : '☆'}
                        </button>
                      ))}
                    </span>
                  </label>
                ))}
              </section>
              <label className="block space-y-2">
                <span>评价意见（选填）</span>
                <Textarea
                  aria-label="评价意见"
                  maxLength={4000}
                  disabled={mutation.isPending}
                  value={evaluation.comment}
                  onChange={event => setEvaluation(value => ({ ...value, comment: event.target.value }))}
                />
              </label>
              <label className="block space-y-2">
                <span>其他想要反馈或说明的情况（可选）</span>
                <Textarea
                  maxLength={4000}
                  disabled={mutation.isPending}
                  value={evaluation.additionalComment}
                  onChange={event => setEvaluation(value => ({ ...value, additionalComment: event.target.value }))}
                />
              </label>
              <label className="block space-y-2">
                <span>验收人电子签名 *</span>
                <canvas
                  ref={signatureCanvas}
                  width={600}
                  height={220}
                  className="h-44 w-full touch-none rounded-lg border border-dashed bg-white"
                  onPointerDown={event => {
                    drawing.current = true;
                    setSignatureDrawn(true);
                    event.currentTarget.setPointerCapture(event.pointerId);
                    const box = event.currentTarget.getBoundingClientRect(),
                      ctx = event.currentTarget.getContext('2d');
                    ctx?.beginPath();
                    ctx?.moveTo(
                      ((event.clientX - box.left) * event.currentTarget.width) / box.width,
                      ((event.clientY - box.top) * event.currentTarget.height) / box.height,
                    );
                  }}
                  onPointerMove={event => {
                    if (!drawing.current) return;
                    const box = event.currentTarget.getBoundingClientRect(),
                      ctx = event.currentTarget.getContext('2d');
                    if (ctx) {
                      ctx.lineWidth = 3;
                      ctx.strokeStyle = '#172b4d';
                      ctx.lineTo(
                        ((event.clientX - box.left) * event.currentTarget.width) / box.width,
                        ((event.clientY - box.top) * event.currentTarget.height) / box.height,
                      );
                      ctx.stroke();
                    }
                  }}
                  onPointerUp={() => {
                    drawing.current = false;
                  }}
                  onPointerCancel={() => {
                    drawing.current = false;
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    signatureCanvas.current?.getContext('2d')?.clearRect(0, 0, 600, 220);
                    setSignatureDrawn(false);
                  }}
                >
                  清除签名
                </Button>
              </label>
              <label className="block space-y-2">
                <span>验收日期 *</span>
                <Input
                  type="date"
                  required
                  value={evaluation.evaluationDate}
                  onChange={event => setEvaluation(value => ({ ...value, evaluationDate: event.target.value }))}
                />
              </label>
              <Button type="submit" disabled={mutation.isPending || !evaluation.contactName.trim()}>
                {mutation.isPending ? '正在提交…' : '确认并提交客户评价'}
              </Button>
            </form>
          )}
        </>
      ) : (
        <p className="text-sm text-destructive">{getErrorMessage(query.error, '调试客户评价链接不可用')}</p>
      )}
      {mutation.isError ? (
        <p className="text-sm text-destructive">{getErrorMessage(mutation.error, '提交失败，请重试')}</p>
      ) : null}
    </main>
  );
}
