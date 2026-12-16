import { SubmissionFeedback, type SubmissionIssue } from './SubmissionFeedback';
import { CheckinAction } from './CheckinAction';
import { ArrivalRecord } from './ArrivalRecord';
import { useExecutionGuard, type ExecutionGuard } from './useExecutionGuard';
import {constructionMissingItems,constructionSubmitErrors} from '@shared/delivery-source/task-submit-validation';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { resolveAppUrl } from '@lark-apaas/client-toolkit/utils/resolveAppUrl';
import { getDataloom } from '@lark-apaas/client-toolkit/dataloom';
import { getDefaultBucketId } from '@lark-apaas/client-toolkit/tools/storage';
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
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { Image } from '@client/src/delivery/legacy/components/ui/image';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@client/src/delivery/legacy/components/ui/dialog';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { TicketAttachment } from './TicketAttachment';
import { formatDateTime } from '../tickets/format';
import AppointmentStep from './AppointmentStep';
import { NodeCompletionStatus } from './NodeCompletionStatus';

export default function ConstructionExecutionPanel({
  ticket,
  onGuardChange,
  readOnly = false,
  reviewSceneId,reviewGps,reviewAccess=false,
}: {
  ticket: TicketDetail;
  onGuardChange?: (value: ExecutionGuard) => void;
  readOnly?: boolean;reviewAccess?:boolean;reviewSceneId?:string;reviewGps?:string;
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
    [qrOpen, setQrOpen] = useState(false);
  const [submitMissing, setSubmitMissing] = useState<SubmissionIssue[]>([]);

  const doc = query.data,
    signed = Boolean(doc?.state.signIn ? !(doc.state.signIn.longitude===0&&doc.state.signIn.latitude===0) : ticket.checkinAt),
    locked = readOnly || Boolean(doc?.state.submittedAt) || ticket.currentNode !== 'construction';
  useEffect(() => {
    if (doc && !dirty) setDraft(doc.state.draft);
  }, [doc, dirty]);
  useEffect(() => {
    if (!doc) return;
    if (stage === 'sign' && signed && !doc.state.submittedAt) return;
    setStage(
      doc.state.submittedAt
        ? (doc.needsCustomer?'customer':'finish')
        : signed
          ? 'execution'
          : doc.appointmentAt
            ? 'sign'
            : 'appointment',
    );
  }, [doc?.state.submittedAt, doc?.needsCustomer, signed]);
  const token = doc?.state.customerToken;
  const acceptanceUrl = token
    ? resolveAppUrl(`/delivery/construction-acceptance/${ticket.id}/${token}`)
    : '';
  useEffect(() => {
    let active = true;
    setQr('');
    if (acceptanceUrl)
      QRCode.toDataURL(acceptanceUrl, { width: 240, margin: 2 })
        .then((value) => {
          if (active) setQr(value);
        })
        .catch(() => toast.error('验收二维码生成失败，请刷新重试'));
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
        body.action === 'save' ? '暂存成功' : body.action === 'submit' ? '提交成功，已进入施工审核' : body.action === 'sign' ? '已签到' : '已保存',
      );
    },
    onError: (error, body) => { if(body.action==='correctArrival'||body.action==='sign'||body.action==='submit')void query.refetch(); if (body.action !== 'appointment') toast.error(getErrorMessage(error, '施工操作失败')); },
  });
  const qrAttempted=useRef(false);
  useEffect(()=>{if(stage!=='customer'){qrAttempted.current=false;return;}if(!readOnly&&doc?.needsCustomer&&!doc.state.customerToken&&!doc.state.customerReceivedAt&&!mutation.isPending&&!qrAttempted.current){qrAttempted.current=true;mutation.mutate({action:'qr',revision:doc.revision});}},[stage,doc?.needsCustomer,doc?.state.customerToken,readOnly,mutation.isPending]);
  const upload = useMutation({
    mutationFn: async ({ category, file }: { category: string; file: File }) => {
      const store = await getDataloom(),
        path = `construction/${ticket.id}/${crypto.randomUUID()}-${file.name.replace(/[^\p{L}\p{N}._-]/gu, '_')}`;
      const result = await store.storage
        .from(getDefaultBucketId())
        .uploadFile(file, { filePath: path });
      if (result.error !== null) throw result.error;
      if (!result.data?.download_url) throw new Error('上传未返回有效地址');
      return {
        category,
        file: {
          name: file.name,
          url: resolveAppUrl(result.data.download_url),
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
  if ((query.isError && stage !== 'appointment') || !doc || !draft)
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
  function saveMaterials(action: 'save'|'submit') {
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
    saving.current = true;
    mutation.mutate({ action, revision: doc.revision, draft });
  }
  const missing = constructionMissingItems(doc.requirements, draft);
  const materials = stage === 'execution' || stage === 'process' || stage === 'finish';
  const blockers = missing.filter(item => stage === 'finish' || item.stage === stage);
  const recordedAt = doc.state.signIn?.time ?? ticket.checkinAt;
  const qrBlock = doc.needsCustomer ? (
    <div className="space-y-3 text-sm">
      {doc.state.customerReceivedAt?<>
        <p className="text-emerald-700">客户已确认验收</p>
        <p>客户确认时间：{formatDateTime(doc.state.customerReceivedAt)}</p>
        <p className="text-muted-foreground">施工执行已完成；交付工单后续验收资料由指定验收人员办理。</p>
      </>:<>
        <p>请客户扫码确认施工验收。</p>
        {qr?<Image src={qr} width={240} alt="客户施工验收二维码"/>:<p>{token?'二维码生成中…':mutation.isPending?'二维码生成中…':'验收二维码暂未取得，请重试生成。'}</p>}
        <p>客户确认结果：尚未确认</p>
      </>}
      {!token&&!readOnly?<Button variant="outline" disabled={mutation.isPending} onClick={()=>mutation.mutate({action:'qr',revision:doc.revision})}>重新生成二维码</Button>:<Button variant="outline" onClick={()=>void query.refetch()}>刷新结果</Button>}
    </div>
  ) : null;
  return (
    <section ref={panel} className="min-w-0 space-y-5 rounded-xl border bg-background p-4 [overflow-wrap:anywhere]">
      <h2 className="font-semibold">施工执行情况</h2>{doc.state.review&&<p>施工审核：{doc.state.review.result==='pending'?'待审核':doc.state.review.result==='approved'?'已通过':'不通过：'+doc.state.review.reason}</p>}
      {locked && <p role="status" className="text-sm text-muted-foreground">{doc.state.submittedAt ? '施工资料已提交' : '当前施工资料仅可查看'}</p>}
      <p className="text-xs text-muted-foreground">按顺序查看施工节点，点击卡片进入；影像节点提交施工资料后标记完成。</p>
      <nav aria-label="施工服务进度" className="work-steps construction-node-grid grid grid-cols-3 gap-2 scroll-mt-16">
        {CONSTRUCTION_STEPS.filter(
          ([value]) => value !== 'customer' || doc.needsCustomer,
        ).map(([value, label], index) => {
          const complete = value === 'appointment' ? !!doc.appointmentAt
            : value === 'sign' ? signed
              : value === 'customer' ? !!doc.state.customerReceivedAt : !!doc.state.submittedAt;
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
          lockedReason={locked || doc.state.completedAt || ['closed','completed','cancelled','pending_dispatch'].includes(ticket.status)
              ? '当前仅可查看预约时间。' : ''}
          save={command => mutation.mutateAsync(command)}
          read={async () => (await query.refetch({ throwOnError: true })).data!}
          next="下一步：签到" onNext={() => setStage('sign')} />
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
          ) : locked ? <p>尚未签到</p> : !doc.appointmentAt ? (
            <Button className="w-full" disabled={busy} onClick={() => setStage('appointment')}>去预约</Button>
          ) : (
            <>
              <CheckinAction photo={false} key={ticket.id} busy={busy} repair={!!doc.state.signIn} submit={getPoint => {
                const { longitude, latitude } = getPoint();
                return mutation.mutateAsync({ action: 'sign', revision: doc.revision, longitude, latitude });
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
                {(draft.files[rule.key] ?? []).map((file, index) => (
                  <div key={file.filePath}>
                    <TicketAttachment url={file.url} name={file.name} />
                    {!locked ? (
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
                {!locked ? (
                  <Input
                    type="file" className="text-transparent file:text-foreground"
                    aria-label={rule.label}
                    accept={rule.key === 'checklist' ? 'image/*,.pdf,.doc,.docx,.xls,.xlsx' : 'image/*'}
                    disabled={busy || (draft.files[rule.key]?.length ?? 0) >= rule.max}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) upload.mutate({ category: rule.key, file });
                      event.target.value = '';
                    }}
                  />
                ) : null}
              </section>
            ))}
          {stage === 'process' ? (
            <>
              <h3 data-missing="hiddenRecords" tabIndex={-1} className="scroll-mt-16 font-medium focus:ring-2 focus:ring-primary">隐蔽工程随工记录表</h3>
              {!locked && missing.some(item => item.key === 'hiddenRecords') && <p className="text-sm text-muted-foreground">至少填写一条记录，各项必填，数量不得小于 0。</p>}
              {draft.hiddenRecords.map((record, index) => (
                <div key={index} className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
                  {!locked&&<div className="flex justify-end sm:col-span-2"><Button type="button" variant="ghost" className="text-destructive" disabled={busy} aria-label={'删除第'+(index+1)+'条随工记录'} onClick={()=>{update({...draft,hiddenRecords:draft.hiddenRecords.filter((_,i)=>i!==index)});toast.success('已删除记录，请暂存保存');}}>删除</Button></div>}
                  {(
                    [
                      ['part', '部位'],
                      ['item', '隐检项目'],
                      ['spec', '规格'],
                      ['quantity', '数量'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="text-sm">
                      {label}
                      <Input
                        disabled={locked || busy}
                        value={record[field]}
                        onChange={(event) =>
                          update({
                            ...draft,
                            hiddenRecords: draft.hiddenRecords.map((item, i) =>
                              i === index ? { ...item, [field]: event.target.value } : item,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                </div>
              ))}
              {!locked ? (
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    update({
                      ...draft,
                      hiddenRecords: [
                        ...draft.hiddenRecords,
                        { part: '', item: '', spec: '', quantity: '' },
                      ],
                    })
                  }
                >
                  增加记录
                </Button>
              ) : null}
              <h3>进度更新</h3>
              <label className="block text-sm">
                完成比例%
                <Input
                  disabled={locked || busy}
                  type="number"
                  min={0}
                  max={100}
                  value={draft.progressPct}
                  onChange={(event) => update({ ...draft, progressPct: event.target.value })}
                />
              </label>
              <label className="block text-sm">
                当日进度说明
                <Textarea
                  disabled={locked || busy}
                  value={draft.progressNote}
                  onChange={(event) => update({ ...draft, progressNote: event.target.value })}
                />
              </label>
              {(doc.state.progress ?? []).map((entry, index) => (
                <p key={index} className="text-sm">
                  {formatDateTime(entry.time)}：{entry.pct}% {entry.note}
                </p>
              ))}
            </>
          ) : null}
        </div>
      ) : null}
      {materials && (doc.state.submissions?.length ?? 0) > 0 && (
        <section className="space-y-3 border-t pt-4">
          <h3 className="font-medium">施工提交记录</h3>
          {doc.state.submissions.map((submission, index) => (
            <details key={index} className="space-y-2 rounded-lg border p-3 text-sm">
              <summary className="cursor-pointer">
                第 {index + 1} 次提交 · {formatDateTime(submission.submittedAt)} ·
                {submission.review.result === 'pending' ? '待审核' : submission.review.result === 'approved' ? '已通过' : '已退回'}
              </summary>
              {submission.review.reason && <p>审核说明：{submission.review.reason}</p>}
              <a className="text-primary underline" href={submission.sourceUrl} target="_blank" rel="noreferrer">本次施工清单</a>
              {submission.budget.map(item => (
                <p key={item.key}>第 {item.row} 行 · {item.name} · 合计 {item.quantity} · {item.photo || '无附加拍照要求'}</p>
              ))}
              {Object.entries(submission.draft.files).map(([category, files]) => (
                <div key={category} className="space-y-2">
                  <p>{submission.budget.find(item => item.key === category)?.name
                    || doc.requirements.find(rule => rule.key === category)?.label
                    || '历史施工资料'}</p>
                  <div className="flex flex-wrap gap-2">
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
      {materials && !locked && (
        <footer className="space-y-3 border-t pt-4">
          {((!signed || !doc.appointmentAt) && stage === 'finish' || blockers.length > 0) && (
            <div className="space-y-1 text-sm">
              <p className="font-medium">待补资料 · 点击前往</p>
              {(!signed || !doc.appointmentAt) && stage === 'finish' && (
                <Button variant="ghost" className="text-primary px-0" disabled={busy} onClick={() => jump(doc.appointmentAt ? 'sign' : 'appointment')}>
                  {doc.appointmentAt ? '完成签到' : '先预约上门，再签到'}
                </Button>
              )}
              {blockers.map(item => (
                <Button key={item.key} variant="ghost" disabled={busy}
                  className="h-auto w-full justify-start whitespace-normal px-0 text-left text-primary"
                  onClick={() => jump(item.stage, item.key)}>
                  {item.stage !== stage ? ({ execution: '施工前影像 · ', process: '施工过程影像 · ', finish: '完工影像 · ' } as Record<string,string>)[item.stage] : ''}{item.label}
                </Button>
              ))}
            </div>
          )}
          <p role="status" className="text-sm text-muted-foreground">
            {mutation.isPending ? (mutation.variables?.action === 'submit' ? '正在提交…' : '正在保存…')
              : mutation.isError && ['save','submit'].includes(mutation.variables?.action ?? '') ? '操作失败，当前资料已保留，请重试。'
              : dirty ? '资料有变更，尚未暂存' : mutation.isSuccess && mutation.variables.action === 'save' ? '资料已暂存' : '暂存后可稍后继续填写'}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" className="min-h-11 flex-1" disabled={busy}
              onClick={() => saveMaterials('save')}>暂存</Button>
            {stage !== 'finish' && <Button className="min-h-11 flex-[2]" disabled={busy} onClick={() => jump(stage === 'execution' ? 'process' : 'finish')}>
              {stage === 'execution' ? '前往施工过程影像' : '前往完工影像'}
            </Button>}
          </div>
        </footer>
      )}
      {!locked && <footer aria-label="施工任务提交" className="sticky bottom-0 z-10 border-t bg-background py-3">
        <Button className="min-h-11 w-full" disabled={busy} onClick={() => saveMaterials('submit')}>
          {mutation.isPending && mutation.variables?.action === 'submit' ? '正在提交…' : '提交施工资料'}
        </Button>
      </footer>}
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
    </section>
  );
}
