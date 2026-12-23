import './mobile.css';
import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Circle, Star } from 'lucide-react';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {
  CustomerAcceptanceView,
  CustomerSubmittedEvaluation,
  DebuggingCustomerEvaluation,
  DebuggingEvaluationRatingKey,
} from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@client/src/delivery/legacy/components/ui/dialog';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { Textarea } from '@client/src/components/ui/textarea';
import CustomerEvaluationGate, {
  isUnauthorizedError,
  type CustomerEvaluationSession,
} from './CustomerEvaluationGate';
import CustomerSubmittedNotice from './CustomerSubmittedNotice';

const RATING_FIELDS: ReadonlyArray<[DebuggingEvaluationRatingKey, string]> = [
  ['serviceAttitudeRating', '服务态度'],
  ['serviceTimelinessRating', '服务及时'],
  ['technicalLevelRating', '技术水平'],
  ['clarityRating', '表达清晰'],
];

const pad = (value: number): string => String(value).padStart(2, '0');
const formatDateTime = (value: string | null | undefined): string => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const initialEvaluation: DebuggingCustomerEvaluation = {
  submitterAccount: '',
  submitterPhone: '',
  submitterLoginProvider: '',
  resolved: '已解决',
  serviceAttitudeRating: null,
  serviceTimelinessRating: null,
  technicalLevelRating: null,
  clarityRating: null,
  comment: '',
  signatureData: '',
};

function DebuggingTicketSummary({ view }: { view: CustomerAcceptanceView<DebuggingCustomerEvaluation> }) {
  return (
    <section
      className="divide-y divide-border rounded-xl border bg-background text-sm"
      aria-label="工单信息"
    >
      {(
        [
          ['提单时间', formatDateTime(view.createdAt)],
          ['解决时间', formatDateTime(view.resolvedAt)],
          ['项目名称', view.projectName ?? '—'],
          ['项目地址', view.serviceAddress ?? '—'],
        ] as const
      ).map(([label, value]) => (
        <div
          key={label}
          className="flex items-center justify-between gap-3 px-4 py-3"
        >
          <span className="shrink-0">{label}</span>
          <span className="min-w-0 break-words text-right text-muted-foreground">
            {value}
          </span>
        </div>
      ))}
    </section>
  );
}

function DebuggingSubmittedEvaluation({ view }: { view: CustomerAcceptanceView<DebuggingCustomerEvaluation> }) {
  const submitted = view.evaluation;
  return (
    <section
      className="space-y-2 rounded-xl border bg-background p-4 text-sm"
      aria-label="已提交评价"
    >
      <CustomerSubmittedNotice />
      <p className="text-base font-semibold text-emerald-700">评价已提交</p>
      <p>提交时间：{formatDateTime(view.receivedAt)}</p>
      {submitted?.resolved && <p>是否已解决：{submitted.resolved}</p>}
      {RATING_FIELDS.map(([key, label]) =>
        submitted?.[key] ? (
          <p key={key}>
            {label}：{submitted[key]} 星
          </p>
        ) : null,
      )}
      {submitted?.comment && (
        <p className="break-words">评价说明：{submitted.comment}</p>
      )}
      {submitted?.signatureData && <p>签名：已签名</p>}
      {submitted?.submitterAccount && (
        <p>提交账户：{submitted.submitterAccount}</p>
      )}
      {submitted?.submitterPhone && (
        <p>提交手机号：{submitted.submitterPhone}</p>
      )}
      {submitted?.submitterLoginProvider && (
        <p>登录来源：{submitted.submitterLoginProvider}</p>
      )}
    </section>
  );
}

interface DebuggingAcceptanceContentProps {
  id: string;
  token: string;
  session: CustomerEvaluationSession;
  onExpired: () => void;
}

function DebuggingAcceptanceContent({ id, token, session, onExpired }: DebuggingAcceptanceContentProps) {
  const navigate = useNavigate(),
    url = `/api/employee-auth/customer-eval/debugging/customer/${id}/${token}`;
  const [evaluation, setEvaluation] = useState<DebuggingCustomerEvaluation>({
    ...initialEvaluation,
    submitterAccount: session.phone,
    submitterPhone: session.phone,
    submitterLoginProvider: '手机号验证码登录',
  });
  const [signOpen, setSignOpen] = useState(false);
  const [signatureDrawn, setSignatureDrawn] = useState(false);
  const signatureCanvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const setRating = (key: DebuggingEvaluationRatingKey, rating: number) =>
    setEvaluation(value => ({ ...value, [key]: rating }));
  const query = useQuery({
    queryKey: ['debugging-customer', id, token],
    queryFn: async () => {
      try {
        return (
          await axiosForBackend<CustomerAcceptanceView<DebuggingCustomerEvaluation>>({
            url,
            method: 'GET',
            params: { auth: session.auth },
            meta: { autoJumpToLogin: false },
          })
        ).data;
      } catch (error) {
        if (isUnauthorizedError(error)) onExpired();
        throw error;
      }
    },
    retry: false,
    refetchOnWindowFocus: 'always',
    refetchInterval: current => (current.state.data?.receivedAt ? false : 10000),
  });
  const mutation = useMutation({
    mutationFn: async (body: DebuggingCustomerEvaluation) =>
      (
        await axiosForBackend<CustomerAcceptanceView<DebuggingCustomerEvaluation>>({
          url,
          method: 'POST',
          data: body,
          params: { auth: session.auth },
          meta: { autoJumpToLogin: false },
        })
      ).data,
    retry: false,
    onSuccess: () => void query.refetch(),
    onError: error => {
      if (isUnauthorizedError(error)) onExpired();
    },
  });
  const clearSignature = () => {
    signatureCanvas.current?.getContext('2d')?.clearRect(0, 0, 600, 220);
    setSignatureDrawn(false);
  };
  const confirmSignature = () => {
    const signatureData = signatureCanvas.current?.toDataURL('image/png') ?? '';
    if (!signatureData) return;
    setEvaluation(value => ({ ...value, signatureData }));
    setSignOpen(false);
  };
  const view = mutation.data ?? query.data;
  const receivedAt = view?.receivedAt;
  const submitted = mutation.data?.evaluation ?? query.data?.evaluation;
  return (
    <main className="delivery-mobile mx-auto max-w-md space-y-4">
      <header className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="返回"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Button>
        <h1 className="flex-1 text-center text-base font-semibold">服务评价</h1>
        <span className="size-9" aria-hidden />
      </header>
      {query.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : view ? (
        <>
          <DebuggingTicketSummary view={view} />
          {receivedAt ? (
            <DebuggingSubmittedEvaluation view={view} />
          ) : (
            <form
              className="space-y-4"
              onSubmit={event => {
                event.preventDefault();
                if (!evaluation.comment.trim() || mutation.isPending || mutation.isSuccess) return;
                mutation.mutate({ ...evaluation, submitterAccount: session.phone, submitterPhone: session.phone, submitterLoginProvider: '手机号验证码登录' });
              }}
            >
              <p className="text-sm text-muted-foreground">登录手机号：{session.phone}</p>
              <section className="divide-y divide-border rounded-xl border bg-background text-sm">
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span>是否已解决</span>
                  <span
                    className="flex items-center gap-4"
                    role="radiogroup"
                    aria-label="是否已解决"
                  >
                    {(['已解决', '未解决'] as const).map(option => (
                      <button
                        key={option}
                        type="button"
                        role="radio"
                        aria-checked={evaluation.resolved === option}
                        className="flex items-center gap-1.5"
                        onClick={() =>
                          setEvaluation(value => ({ ...value, resolved: option }))
                        }
                      >
                        {evaluation.resolved === option ? (
                          <CheckCircle2 className="size-5 text-primary" aria-hidden />
                        ) : (
                          <Circle
                            className="size-5 text-muted-foreground"
                            aria-hidden
                          />
                        )}
                        <span>{option}</span>
                      </button>
                    ))}
                  </span>
                </div>
                {RATING_FIELDS.map(([key, label]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <span>{label}</span>
                    <span
                      className="flex items-center gap-1"
                      role="radiogroup"
                      aria-label={label}
                    >
                      {[1, 2, 3, 4, 5].map(rating => (
                        <button
                          key={rating}
                          type="button"
                          role="radio"
                          aria-checked={(evaluation[key] ?? 0) === rating}
                          aria-label={`${label} ${rating} 星`}
                          className="p-1"
                          onClick={() => setRating(key, rating)}
                        >
                          <Star
                            className={
                              (evaluation[key] ?? 0) >= rating
                                ? 'size-6 fill-amber-400 text-amber-400'
                                : 'size-6 text-muted-foreground'
                            }
                            aria-hidden
                          />
                        </button>
                      ))}
                    </span>
                  </div>
                ))}
                <label className="block px-4 py-3">
                  <span>
                    <span className="mr-0.5 text-destructive">*</span>评价说明
                  </span>
                  <Textarea
                    required
                    aria-label="评价说明"
                    className="mt-2 min-h-24"
                    placeholder="请输入评价说明"
                    maxLength={4000}
                    disabled={mutation.isPending}
                    value={evaluation.comment}
                    onChange={event =>
                      setEvaluation(value => ({
                        ...value,
                        comment: event.target.value,
                      }))
                    }
                  />
                </label>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span>签名</span>
                  <button
                    type="button"
                    className="text-primary"
                    onClick={() => {
                      setSignatureDrawn(false);
                      setSignOpen(true);
                    }}
                  >
                    {evaluation.signatureData ? '已签名，点击重签' : '点击签名'}
                  </button>
                </div>
              </section>
              {mutation.isError ? (
                <p className="text-sm text-destructive">
                  {getErrorMessage(mutation.error, '提交失败，请重试')}
                </p>
              ) : null}
              <Button
                type="submit"
                className="w-full"
                disabled={mutation.isPending || mutation.isSuccess || !evaluation.comment.trim()}
              >
                {mutation.isPending ? '正在提交…' : '提交'}
              </Button>
            </form>
          )}
        </>
      ) : (
        <p className="text-sm text-destructive">
          {getErrorMessage(query.error, '调试客户评价链接不可用')}
        </p>
      )}
      <Dialog open={signOpen} onOpenChange={setSignOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>手写签名</DialogTitle>
          </DialogHeader>
          <canvas
            ref={signatureCanvas}
            width={600}
            height={220}
            aria-label="手写签名"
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
                  ((event.clientX - box.left) * event.currentTarget.width) /
                    box.width,
                  ((event.clientY - box.top) * event.currentTarget.height) /
                    box.height,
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
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={clearSignature}
            >
              清除
            </Button>
            <Button
              type="button"
              className="flex-1"
              disabled={!signatureDrawn}
              onClick={confirmSignature}
            >
              确认签名
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}

export default function DebuggingAcceptancePage() {
  const { id = '', token = '' } = useParams();
  const navigate = useNavigate();
  const submittedQuery = useQuery({
    queryKey: ['debugging-customer-submitted', id, token],
    queryFn: async () =>
      (await axiosForBackend<CustomerSubmittedEvaluation<DebuggingCustomerEvaluation>>({
        url: `/api/employee-auth/customer-eval/debugging/customer/${id}/${token}/submitted`,
        method: 'GET',
        meta: { autoJumpToLogin: false },
      })).data,
    retry: false,
  });
  if (submittedQuery.isLoading) {
    return (
      <main className="delivery-mobile mx-auto max-w-md space-y-4">
        <header className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="icon" aria-label="返回" onClick={() => navigate(-1)}>
            <ArrowLeft className="size-5" aria-hidden />
          </Button>
          <h1 className="flex-1 text-center text-base font-semibold">服务评价</h1>
          <span className="size-9" aria-hidden />
        </header>
        <Skeleton className="h-64 w-full" />
      </main>
    );
  }
  if (submittedQuery.isError) {
    return (
      <main className="delivery-mobile mx-auto max-w-md space-y-4">
        <header className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="icon" aria-label="返回" onClick={() => navigate(-1)}>
            <ArrowLeft className="size-5" aria-hidden />
          </Button>
          <h1 className="flex-1 text-center text-base font-semibold">服务评价</h1>
          <span className="size-9" aria-hidden />
        </header>
        <p className="text-sm text-destructive">
          {getErrorMessage(submittedQuery.error, '调试客户评价链接不可用')}
        </p>
      </main>
    );
  }
  if (submittedQuery.data?.submitted && submittedQuery.data.view) {
    return (
      <main className="delivery-mobile mx-auto max-w-md space-y-4">
        <header className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="icon" aria-label="返回" onClick={() => navigate(-1)}>
            <ArrowLeft className="size-5" aria-hidden />
          </Button>
          <h1 className="flex-1 text-center text-base font-semibold">服务评价</h1>
          <span className="size-9" aria-hidden />
        </header>
        <DebuggingTicketSummary view={submittedQuery.data.view} />
        <DebuggingSubmittedEvaluation view={submittedQuery.data.view} />
      </main>
    );
  }
  return (
    <CustomerEvaluationGate kind="debugging" id={id} token={token}>
      {(session, onExpired) => (
        <DebuggingAcceptanceContent id={id} token={token} session={session} onExpired={onExpired} />
      )}
    </CustomerEvaluationGate>
  );
}
