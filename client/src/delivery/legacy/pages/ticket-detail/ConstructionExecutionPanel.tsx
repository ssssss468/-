import { uploadEmployeeAwareFile } from '@client/src/employee-auth/employee-upload';
import { useDebouncedAutoSave } from '@client/src/delivery/legacy/hooks/use-debounced-auto-save';
import { watermarkImageFile } from '@client/src/delivery/legacy/utils/watermark-image';
import { deliveryStorageUrl } from '@shared/delivery-source/storage-url';
import { CheckinAction } from './CheckinAction';
import { ArrivalRecord } from './ArrivalRecord';
import { useExecutionGuard, type ExecutionGuard } from './useExecutionGuard';
import {constructionMissingItems,constructionSubmitErrors,constructionNodeComplete} from '@shared/delivery-source/task-submit-validation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { customerPageUrl } from '@client/src/employee-auth/employee-links';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import {
  CONSTRUCTION_STEPS,
  type ConstructionCommand,
  type ConstructionDocument,
  type ConstructionDraft,
  type ConstructionStep,
  type TicketDetail,
} from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';
import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { CustomerEvaluationQr } from './CustomerEvaluationQr';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@client/src/delivery/legacy/components/ui/dialog';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { isImageAttachment, TicketAttachment } from './TicketAttachment';
import { formatDateTime } from '../tickets/format';
import { SubmissionFeedback, type SubmissionIssue } from './SubmissionFeedback';
import AppointmentStep from './AppointmentStep';
import { NodeCompletionStatus } from './NodeCompletionStatus';
import { ConstructionSaveHistory } from './ConstructionSaveHistory';
import ExecutionSaveBar from './ExecutionSaveBar';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

const EMPTY_CONSTRUCTION_DRAFT: ConstructionDraft = {
  files: {},
  hiddenRecords: [],
  progressPct: '',
  progressNote: '',
  abnormalReason: '',
};

function materialsFailureMessage(error: unknown) {
  const status = (error as { response?: { status?: number } } | null)?.response?.status;
  const reason = getErrorMessage(error, '请求失败或超时，保存结果尚未确认');
  const conflict = status === 409 || /工单已更新|版本|冲突|revision/i.test(reason);
  return conflict
    ? '工单已更新，本地草稿仍保留在当前页面。请先读取最新保存记录，核对后再暂存；请勿直接刷新或关闭页面。'
    : `${reason}。本地草稿仍保留在当前页面，请先读取最新保存记录确认结果，再重试；请勿直接刷新或关闭页面。`;
}

export default function ConstructionExecutionPanel({
  ticket,
  onGuardChange,
  readOnly = false,
  autoSave = false,
  reviewSceneId,reviewGps,reviewAccess=false,
  beforeHistory,
  beforeContent,
}: {
  ticket: TicketDetail;
  onGuardChange?: (value: ExecutionGuard) => void;
  readOnly?: boolean;autoSave?: boolean;reviewAccess?:boolean;reviewSceneId?:string;reviewGps?:string;
  beforeHistory?: ReactNode;
  beforeContent?: ReactNode;
}) {
  const endpoint=reviewAccess?'/api/delivery-migrated/construction/tickets/'+ticket.id+'/review-execution':reviewSceneId?'/api/delivery-migrated/review-scenes/'+reviewSceneId+'/task/construction?role=worker':`/api/delivery-migrated/construction/tickets/${ticket.id}`;
  const cache = useQueryClient(),
    key = ['construction-execution', ticket.id,reviewSceneId];
  const query = useQuery({
    queryKey: key,
    queryFn: async () =>
      (
        await axiosForBackend<ConstructionDocument>({
          url: endpoint,
          method: 'GET',
        })
      ).data,
    retry: false,
    refetchInterval: current => current.state.data?.state.submittedAt ? 15000 : false,
  });
  const [stage, setStage] = useState<ConstructionStep>('appointment'),
    [draft, setDraft] = useState<ConstructionDraft | null>(null),
    [dirty, setDirty] = useState(false),
    [qr, setQr] = useState(''),
    [qrOpen, setQrOpen] = useState(false),
    [submitMissing, setSubmitMissing] = useState<SubmissionIssue[]>([]);

  const doc = query.data,
    signed = Boolean(doc?.state.signIn ? !(doc.state.signIn.longitude===0&&doc.state.signIn.latitude===0) : ticket.checkinAt),
    locked = readOnly || Boolean(doc?.state.submittedAt) || Boolean(doc?.state.completedAt);
  const revisionRef = useRef(0);
  revisionRef.current = doc?.revision ?? revisionRef.current;
  const draftRef = useRef<ConstructionDraft | null>(null);
  draftRef.current = draft;
  useEffect(() => {
    if (doc && !dirty) setDraft(doc.state.draft);
  }, [doc, dirty]);
  const initializedTicket = useRef('');
  const stageRef = useRef<ConstructionStep>('appointment');
  stageRef.current = stage;
  const completionRef = useRef<Record<ConstructionStep, boolean> | null>(null);
  useEffect(() => {
    if (!doc || initializedTicket.current === ticket.id) return;
    initializedTicket.current = ticket.id;
    completionRef.current = null;
    setStage(
      doc.state.submittedAt
        ? (doc.needsCustomer?'customer':'finish')
        : signed
          ? 'execution'
          : doc.appointmentAt
            ? 'sign'
            : 'appointment',
    );
  }, [doc, signed, ticket.id]);
  useEffect(() => {
    if (!doc || !draft) return;
    const current = Object.fromEntries(CONSTRUCTION_STEPS.map(([value]) => [
      value, constructionNodeComplete(doc, draft, value, signed),
    ])) as Record<ConstructionStep, boolean>;
    const previous = completionRef.current;
    completionRef.current = current;
    if (!previous) return;
    const index = CONSTRUCTION_STEPS.findIndex(([value]) => value === stageRef.current);
    if (index < 0) return;
    const step = CONSTRUCTION_STEPS[index][0];
    if (previous[step] === false && current[step]) {
      const next = CONSTRUCTION_STEPS[index + 1]?.[0];
      if (next && !(next === 'customer' && !doc.needsCustomer)) setStage(next);
    }
  }, [doc, draft, signed]);
  const token = doc?.state.customerToken;
  const acceptanceUrl = token
    ? customerPageUrl(`/delivery/construction-acceptance/${ticket.id}/${token}`)
    : '';
  useEffect(() => {
    let active = true;
    setQr('');
    if (acceptanceUrl)
      QRCode.toDataURL(acceptanceUrl, { width: 240, margin: 2 })
        .then((value) => {
          if (active) setQr(value);
        })
        .catch(() => toast.error('客户评价二维码生成失败，请刷新重试'));
    return () => {
      active = false;
    };
  }, [acceptanceUrl]);
  const saving = useRef(false);
  const mutation = useMutation({
    onSettled: () => { saving.current = false; },
    mutationFn: async (body: ConstructionCommand) =>
      (
        await axiosForBackend<ConstructionDocument>({
          url: endpoint,
          method: 'POST',
          data: body,
        })
      ).data,
    retry: false,
    onSuccess: async (value, body) => {
      if (body.action === 'appointment') await cache.cancelQueries({ queryKey: key });
      if(['save','progress','submit'].includes(body.action)){setDirty(false);setDraft(value.state.draft);}
      cache.setQueryData(key, value);
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['ticket', ticket.id] }),
        cache.invalidateQueries({ queryKey: ['m-ticket', ticket.id] }),
        cache.invalidateQueries({ queryKey: ['tickets'] }),
        cache.invalidateQueries({ queryKey: ['my-work'] }),
      ]);
      if (body.action === 'submit' && value.needsCustomer && value.state.review?.result!=='pending') {
        setStage('customer');
        setQrOpen(true);
      }
      if(body.action!=='qr' && body.action!=='appointment')toast.success(
        body.action === 'save' ? '暂存成功，可次日继续填写；完成后仍需正式提交' : body.action === 'submit' ? '提交成功，已进入施工审核' : body.action === 'sign' ? '已签到' : '已保存',
      );
    },
    onError: (error, body) => {
      if (body.action === 'save' || body.action === 'progress' || body.action === 'submit') {
        setDirty(true);
        toast.error(materialsFailureMessage(error));
        return;
      }
      if (body.action === 'correctArrival' || body.action === 'sign') void query.refetch();
      if (body.action !== 'appointment') toast.error(getErrorMessage(error, '施工操作失败'));
    },
  });
  const qrAttempted=useRef(false);
  useEffect(()=>{if(stage!=='customer'){qrAttempted.current=false;return;}if(!readOnly&&!reviewAccess&&ticket.currentNode==='construction'&&!doc?.state.completedAt&&!['closed','completed','cancelled','pending_dispatch'].includes(ticket.status)&&doc?.needsCustomer&&!doc.state.customerToken&&!doc.state.customerReceivedAt&&!mutation.isPending&&!qrAttempted.current){qrAttempted.current=true;mutation.mutate({action:'qr',revision:revisionRef.current});}},[stage,doc?.needsCustomer,doc?.state.customerToken,doc?.state.completedAt,readOnly,reviewAccess,ticket.currentNode,ticket.status,mutation.isPending]);
  const upload = useMutation({
    mutationFn: async ({ category, file }: { category: string; file: File }) => {
      const prepared = await watermarkImageFile(file);
      const path = `construction/${ticket.id}/${crypto.randomUUID()}-${prepared.name.replace(/[^\p{L}\p{N}._-]/gu, '_')}`;
      const result = await uploadEmployeeAwareFile(prepared,path);
      if (result.error !== null) throw result.error;
      if (!result.data?.download_url) throw new Error('上传未返回有效地址');
      return {
        category,
        file: {
          name: prepared.name,
          url: deliveryStorageUrl(result.data.download_url, window.location.origin),
          filePath: result.data.file_path ?? path,
        },
      };
    },
    retry: false,
    onSuccess: ({ category, file }) => {
      toast.success('上传成功');
      setDraft((current) =>
        current
          ? {
              ...current,
              files: { ...current.files, [category]: [...(current.files[category] ?? []), file] },
            }
          : current,
      );
      setDirty(true);
    },
    onError: (error: unknown) => toast.error(getErrorMessage(error, '上传失败')),
  });
  const busy = mutation.isPending || upload.isPending;
  const auto = useDebouncedAutoSave<ConstructionDraft>({
    enabled: autoSave && !!doc && !!draft && !locked && ticket.currentNode === 'construction',
    dirty,
    value: draft ?? EMPTY_CONSTRUCTION_DRAFT,
    busy: busy || upload.isPending,
    delayMs: 800,
    save: async (value) => {
      const response = await axiosForBackend<ConstructionDocument>({
        url: endpoint,
        method: 'POST',
        data: { action: 'autosave', revision: revisionRef.current, draft: value },
      });
      return response.data;
    },
    onSaved: (result, sent, latest) => {
      const value = result as ConstructionDocument;
      revisionRef.current = value.revision;
      const keepLocal = JSON.stringify(latest) !== JSON.stringify(sent);
      cache.setQueryData<ConstructionDocument>(key, {
        ...value,
        state: { ...value.state, draft: keepLocal ? latest : value.state.draft },
      });
      setDraft(latest);
      setDirty(keepLocal);
    },
  });
  useExecutionGuard(dirty, busy, onGuardChange);
  const panel = useRef<HTMLElement>(null);
  function jump(next: ConstructionStep, key?: string) {
    setStage(next);
    requestAnimationFrame(() => {
      const target = key
        ? Array.from(panel.current?.querySelectorAll<HTMLElement>('[data-missing]') ?? []).find(el => el.dataset.missing === key)
        : panel.current?.querySelector<HTMLElement>('nav');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'start' });
    });
  }
  const update = (next: ConstructionDraft) => {
    setDraft(next);
    setDirty(true);
  };
  if (query.isLoading)
    return (
      <div className="space-y-3">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  if ((query.isError && stage !== 'appointment' && !dirty) || !doc || !draft)
    return (
      <div className="rounded-lg border p-4">
        <p className="text-sm text-destructive">
          {getErrorMessage(query.error, '施工执行资料读取失败')}
        </p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          重试
        </Button>
      </div>
    );
  async function saveMaterials(action: 'save'|'submit') {
    if (saving.current || busy || locked || !doc || !draft) return;
    if (action === 'submit') {
      const issues: SubmissionIssue[] = [];
      if (!doc.appointmentAt) issues.push({ label: '预约上门时间', go: () => jump('appointment') });
      if (!signed) issues.push({ label: '现场签到', go: () => jump('sign') });
      for (const label of constructionSubmitErrors(doc, draft)) {
        const item = constructionMissingItems(doc.requirements, draft).find(item => item.label === label);
        issues.push({ label, go: () => jump(item?.stage ?? 'execution', item?.key) });
      }
      if (issues.length) { setSubmitMissing(issues); return; }
    }
    await auto.flush();
    const latestDraft = draftRef.current ?? draft;
    if (saving.current || locked) return;
    saving.current = true;
    mutation.mutate({ action, revision: revisionRef.current, draft: latestDraft });
  }
  const materials = stage === 'execution' || stage === 'process' || stage === 'finish';
  const recordedAt = doc.state.signIn?.time ?? ticket.checkinAt;
  const qrBlock = (
    <div className="space-y-3 text-sm">
      {doc.state.customerReceivedAt?<>
        <p className="text-emerald-700">客户评价已提交</p>
        <p>客户评价时间：{formatDateTime(doc.state.customerReceivedAt)}</p>
        {doc.state.customerEvaluation?.comment && <p>评价意见 {doc.state.customerEvaluation.comment}</p>}
        {doc.state.customerEvaluation?.acceptor && <p>验收人 {doc.state.customerEvaluation.acceptor}</p>}
        {doc.state.customerEvaluation?.acceptanceAt && <p>验收时间 {formatDateTime(doc.state.customerEvaluation.acceptanceAt)}</p>}
        {doc.state.customerEvaluation?.acceptanceNormal && <p>是否验收正常 {doc.state.customerEvaluation.acceptanceNormal}</p>}
        {doc.state.customerEvaluation?.acceptanceResult && <p>验收结果 {doc.state.customerEvaluation.acceptanceResult}</p>}
        {doc.state.customerEvaluation?.handoverNote && <p>移交内容说明 {doc.state.customerEvaluation.handoverNote}</p>}
        {doc.state.customerEvaluation?.acceptanceMinutes && <p>客户评价时长 {doc.state.customerEvaluation.acceptanceMinutes} 分钟</p>}
      </>:<>
        <p>请客户扫码提交施工客户评价。</p>
        {doc.customerIncludesAcceptance && <p>本单无需调试，客户评价中包含我方模板的验收结果和移交内容说明。</p>}
        {!qr && <p>{token?'二维码生成中…':mutation.isPending?'二维码生成中…':ticket.currentNode !== 'construction' || doc.state.completedAt ? '历史施工任务未记录客户评价。' : '客户评价二维码暂未取得，请重试生成。'}</p>}
        <p className="font-medium text-amber-700">客户评价结果：尚未提交</p>
      </>}
      {qr && <CustomerEvaluationQr key={qr} src={qr} label="施工客户评价二维码" />}
      {!token&&!readOnly&&!reviewAccess&&ticket.currentNode==='construction'&&!doc.state.completedAt&&!['closed','completed','cancelled','pending_dispatch'].includes(ticket.status)?<Button variant="outline" disabled={mutation.isPending} onClick={()=>mutation.mutate({action:'qr',revision:revisionRef.current})}>{mutation.isPending?'生成中…':'生成客户评价二维码'}</Button>:<Button variant="outline" disabled={query.isFetching} onClick={()=>void query.refetch()}>{query.isFetching?'读取中…':'刷新结果'}</Button>}
    </div>
  );
  return (
    <section ref={panel} className="min-w-0 space-y-5 rounded-xl border bg-background p-4 [overflow-wrap:anywhere]">
      {!reviewAccess&&doc.state.review&&<p>施工审核：{doc.state.review.result==='pending'?'待审核':doc.state.review.result==='approved'?'已通过':'不通过：'+doc.state.review.reason}</p>}
      {dirty&&<p role="status" className="text-sm text-amber-700">{autoSave && auto.status === 'saving' ? '正在自动保存…' : '当前修改尚未保存，请暂存或提交。'}</p>}
      {beforeContent}
      <nav aria-label="施工服务进度" className="work-steps construction-node-grid grid grid-cols-3 gap-2 scroll-mt-16">
        {CONSTRUCTION_STEPS.map(([value, label], index) => {
          const complete = constructionNodeComplete(doc, draft, value, signed);
          return (
          <Button
            key={value}
            variant="ghost"
            aria-pressed={stage === value}
            aria-label={`${index + 1}. ${label}，${complete ? '已完成' : '未完成'}`}
            aria-current={stage === value ? 'step' : undefined}
            className="flex h-auto min-h-24 min-w-0 flex-col gap-1 whitespace-normal px-1 py-2 text-xs"
            disabled={busy}
            onClick={() => setStage(value)}
          >
            <span className={'step-index flex size-7 items-center justify-center rounded-full text-sm '+(stage === value ? 'bg-primary text-primary-foreground' : complete ? 'bg-emerald-100 text-emerald-700' : 'bg-muted text-muted-foreground')}>{complete ? '✓' : index + 1}</span>
            <span className={'node-label ' + (stage === value ? 'text-primary' : 'text-muted-foreground')}>{label}</span>
            <NodeCompletionStatus complete={complete} />
          </Button>
          );
        })}
      </nav>
      {stage === 'appointment' && (
        <AppointmentStep key={ticket.id} appointmentAt={doc.appointmentAt} revision={doc.revision} busy={busy}
          lockedReason={locked || doc.state.completedAt || ['closed','completed','cancelled'].includes(ticket.status)
              ? '当前仅可查看预约时间。' : ''}
          save={command => mutation.mutateAsync(command)}
          read={async () => (await query.refetch({ throwOnError: true })).data!}
        />
      )}
      {stage === 'sign' ? (
        <div className="space-y-3">
          {signed && recordedAt ? (
            <>
              <p role="status" className="text-emerald-700">已签到</p>
              <ArrivalRecord key={ticket.id} recordedAt={recordedAt} revision={doc.revision}
                history={doc.state.arrivalHistory} address={doc.state.signIn?.address} disabled={busy}
                correct={locked || doc.state.completedAt || doc.state.review ? undefined :
                  body => mutation.mutateAsync(body)} />
            </>
          ) : locked ? <p>尚未签到</p> : (
            <>
              <CheckinAction photo={false} key={ticket.id} busy={busy} repair={!!doc.state.signIn} submit={getPoint => {
                const { longitude, latitude } = getPoint();
                return mutation.mutateAsync({ action: 'sign', revision: revisionRef.current, longitude, latitude });
              }} />
              {doc.state.signIn && <p className="text-sm">请补充真实定位，保留原签到时间。</p>}
            </>
          )}
        </div>
      ) : null}
      {materials ? (
        <div className="space-y-5">
          {!doc.requirementsReady && !locked && (
            <div role="alert" className="space-y-2 text-sm text-destructive">
              <p>{doc.budgetError || '施工清单校验尚未就绪'}，可先暂存资料。</p>
              <Button variant="outline" disabled={busy || query.isFetching} onClick={() => void query.refetch()}>重新读取清单</Button>
            </div>
          )}
          {stage === 'process' && doc.requirementsReady && !doc.requirements.some(rule => rule.stage === 'process') &&
            <p className="text-sm text-muted-foreground">施工清单没有需要拍照的过程项目。</p>}
          {doc.requirements
            .filter((rule) => rule.stage === stage)
            .map((rule) => (
              <section key={rule.key} data-missing={rule.key} tabIndex={-1} className="min-w-0 scroll-mt-16 space-y-2 rounded-md border p-3 focus:ring-2 focus:ring-primary">
                <h3 className="text-sm font-medium">{rule.label}</h3>
                <p className="text-xs text-muted-foreground">
                  已上传 {draft.files[rule.key]?.length ?? 0} {rule.key === 'checklist' ? '份' : '张'}；需上传 {rule.min}–{rule.max} {rule.key === 'checklist' ? '份' : '张'}
                </p>
                {upload.variables?.category === rule.key && upload.isPending && <p role="status" className="text-sm">正在上传 {upload.variables.file.name}…</p>}
                {!locked && upload.isError && upload.variables?.category === rule.key && (
                  <div role="alert" className="space-y-1 text-sm text-destructive">
                    <p>{upload.variables.file.name} 上传失败，请重试或重新选择。</p>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => upload.mutate(upload.variables!)}>重试上传</Button>
                  </div>
                )}
                {(draft.files[rule.key] ?? []).length > 0 && <div className="ticket-attachment-grid compact-ticket-attachment-grid grid grid-cols-2 gap-2">
                {(draft.files[rule.key] ?? []).map((file, index) => (
                  <div className="min-w-0 rounded-md border bg-muted/20 p-2" key={file.filePath}>
                    <TicketAttachment
                      url={file.url}
                      name={file.name}
                      removeDisabled={busy}
                      onRemove={!locked && isImageAttachment(file.name, file.filePath) ? () => update({
                        ...draft,
                        files: {
                          ...draft.files,
                          [rule.key]: (draft.files[rule.key] ?? []).filter((_, i) => i !== index),
                        },
                      }) : undefined}
                    />
                    {!locked && !isImageAttachment(file.name, file.filePath) ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          update({
                            ...draft,
                            files: {
                              ...draft.files,
                              [rule.key]: (draft.files[rule.key] ?? []).filter(
                                (_, i) => i !== index,
                              ),
                            },
                          })
                        }
                      >
                        移除
                      </Button>
                    ) : null}
                  </div>
                ))}
                </div>}
                {!locked ? (
                  <Input
                    type="file" className="text-transparent file:text-foreground"
                    aria-label={rule.label}
                    accept={rule.key === 'checklist' ? 'image/*,.pdf,.doc,.docx,.xls,.xlsx' : 'image/*'}
                    multiple
                    disabled={busy || (draft.files[rule.key]?.length ?? 0) >= rule.max}
                    onChange={async (event) => {
                      const input = event.currentTarget;
                      const selected = Array.from(input.files ?? []);
                      input.value = '';
                      if (!selected.length) return;
                      const remaining = rule.max - (draft.files[rule.key]?.length ?? 0);
                      if (selected.length > remaining) {
                        toast.error(`最多上传 ${rule.max} ${rule.key === 'checklist' ? '份' : '张'}，本次仅保留前 ${remaining} 个`);
                      }
                      for (const file of selected.slice(0, Math.max(remaining, 0))) {
                        await upload.mutateAsync({ category: rule.key, file });
                      }
                    }}
                  />
                ) : null}
              </section>
            ))}
        </div>
      ) : null}
      {(stage === 'finish' || stage === 'customer') && !readOnly && !locked && ticket.currentNode === 'construction' && (
        <div className="flex flex-wrap justify-end gap-3 border-t pt-4">
          <Button type="button" aria-label="提交施工资料" className="min-h-11 w-full sm:w-36" disabled={busy} onClick={() => saveMaterials('submit')}>
            {mutation.isPending && mutation.variables?.action === 'submit' ? '正在提交…' : '提交'}
          </Button>
        </div>
      )}
      {!locked && mutation.isError && ['save','progress','submit'].includes(mutation.variables?.action ?? '') && (
        <div role="alert" aria-label="施工保存异常" className="space-y-2 rounded-lg border p-3">
          <p className="text-sm text-destructive">{materialsFailureMessage(mutation.error)}</p>
          <Button variant="outline" disabled={busy || query.isFetching} onClick={() => void query.refetch()}>
            {query.isFetching ? '正在读取…' : '读取最新保存记录'}
          </Button>
          {query.isError && <p className="text-sm text-destructive">最新记录读取失败，本地草稿仍保留，请重试读取。</p>}
        </div>
      )}
      {!readOnly && ticket.currentNode === 'construction' && <ExecutionSaveBar
        ariaLabel="施工全局操作"
        message={locked ? '施工资料已提交，待审核或退回后继续办理。'
          : mutation.isPending ? (mutation.variables?.action === 'submit' ? '正在提交…' : '正在保存…')
          : mutation.isError && ['save','progress','submit'].includes(mutation.variables?.action ?? '') ? materialsFailureMessage(mutation.error)
          : autoSave && auto.status === 'saving' ? '正在自动保存…'
          : autoSave && auto.status === 'saved' ? `已自动保存 ${auto.savedAt}`
          : autoSave && auto.status === 'error' ? `自动保存失败：${getErrorMessage(auto.error, '请点击暂存')}`
          : dirty ? (autoSave ? '资料有变更，正在自动保存' : '资料有变更，请点击暂存')
          : mutation.isSuccess && mutation.variables?.action === 'save' ? '已暂存，可次日继续填写；完成后仍需正式提交'
          : '暂存后可次日继续填写，完成后仍需正式提交'}
        tone={(mutation.isError && ['save','progress','submit'].includes(mutation.variables?.action ?? '')) || (autoSave && auto.status === 'error') ? 'error'
          : (autoSave && auto.status === 'saved') || (mutation.isSuccess && mutation.variables?.action === 'save') ? 'success' : 'muted'}
        disabled={busy || locked}
        saving={mutation.isPending && mutation.variables?.action === 'save'}
        onSave={() => saveMaterials('save')}
      />}
      <SubmissionFeedback title="施工任务" issues={submitMissing} close={() => setSubmitMissing([])} />
      {stage === 'customer' ? qrBlock : null}
      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>验收二维码</DialogTitle>
          </DialogHeader>
          {qrBlock}
        </DialogContent>
      </Dialog>
      {beforeHistory}
      <ConstructionSaveHistory document={doc} />
      {(doc.state.submissions?.length ?? 0) > 0 && (
        <section aria-label="施工提交记录" className="space-y-3 border-t pt-4">
          <h3 className="font-medium">施工提交记录</h3>
          {doc.state.submissions.map((submission, index) => (
            <details key={index} className="space-y-2 rounded-lg border p-3 text-sm">
              <summary className="cursor-pointer">
                第 {index + 1} 次提交 · {formatDateTime(submission.submittedAt)} ·
                {submission.review.result === 'pending' ? '待审核' : submission.review.result === 'approved' ? '已通过' : '已退回'}
              </summary>
              {submission.review.reason && <p>审核说明：{submission.review.reason}</p>}
              <UniversalLink className="text-primary underline" to={submission.sourceUrl} target="_blank" rel="noreferrer">本次施工清单</UniversalLink>
              {submission.budget.map(item => (
                <p key={item.key}>第 {item.row} 行 · {item.name} · 合计 {item.quantity} · {item.photo || '无附加拍照要求'}</p>
              ))}
              {Object.entries(submission.draft.files).map(([category, files]) => (
                <div key={category} className="space-y-2">
                  <p>{submission.budget.find(item => item.key === category)?.name
                    || doc.requirements.find(rule => rule.key === category)?.label
                    || '历史施工资料'}</p>
                  <div className="compact-ticket-attachment-list">
                    {files.map((file, fileIndex) => (
                      <TicketAttachment key={fileIndex} url={file.url} name={file.name} />
                    ))}
                  </div>
                </div>
              ))}
            </details>
          ))}
        </section>
      )}
    </section>
  );
}
