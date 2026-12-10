import {constructionSubmitErrors} from '@shared/delivery-source/task-submit-validation';
import { useEffect, useState } from 'react';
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
import { Calendar } from '@client/src/delivery/legacy/components/ui/calendar';
import { Skeleton } from '@client/src/delivery/legacy/components/ui/skeleton';
import { Image } from '@client/src/delivery/legacy/components/ui/image';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@client/src/delivery/legacy/components/ui/dialog';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { TicketAttachment } from './TicketAttachment';
import { formatDateTime } from '../tickets/format';

export default function ConstructionExecutionPanel({
  ticket,
  readOnly = false,
  reviewSceneId,reviewGps,
}: {
  ticket: TicketDetail;
  readOnly?: boolean;reviewSceneId?:string;reviewGps?:string;
}) {
  const endpoint=reviewSceneId?'/api/delivery-migrated/review-scenes/'+reviewSceneId+'/task/construction?role=worker':`/api/delivery-migrated/construction/tickets/${ticket.id}`;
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
    refetchInterval: 15000,
  });
  const [stage, setStage] = useState<ConstructionStep>('appointment'),
    [draft, setDraft] = useState<ConstructionDraft | null>(null),
    [dirty, setDirty] = useState(false);
  const [date, setDate] = useState<Date>(),
    [time, setTime] = useState('09:00'),
    [qr, setQr] = useState(''),
    [qrOpen, setQrOpen] = useState(false);
  const doc = query.data,
    signed = Boolean(doc?.state.signIn || ticket.checkinAt),
    locked = readOnly || Boolean(doc?.state.submittedAt) || ticket.currentNode !== 'construction';
  useEffect(() => {
    if (doc && !dirty) setDraft(doc.state.draft);
  }, [doc, dirty]);
  useEffect(() => {
    if (!doc) return;
    setStage(
      doc.state.submittedAt
        ? 'customer'
        : signed
          ? 'execution'
          : doc.appointmentAt
            ? 'sign'
            : 'appointment',
    );
  }, [doc?.state.submittedAt, signed, doc?.appointmentAt]);
  const token = doc?.state.customerToken;
  const acceptanceUrl = token
    ? resolveAppUrl(`/construction-acceptance/${ticket.id}/${token}`)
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
  const mutation = useMutation({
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
      setDirty(false);
      setDraft(value.state.draft);
      cache.setQueryData(key, value);
      await Promise.all([
        cache.invalidateQueries({ queryKey: ['ticket', ticket.id] }),
        cache.invalidateQueries({ queryKey: ['m-ticket', ticket.id] }),
        cache.invalidateQueries({ queryKey: ['tickets'] }),
        cache.invalidateQueries({ queryKey: ['my-work'] }),
      ]);
      if (body.action === 'submit' && value.needsCustomer) {
        setStage('customer');
        setQrOpen(true);
      }
      toast.success(
        body.action === 'save' ? '已暂存' : body.action === 'submit' ? '施工资料已提交' : body.action === 'sign' ? '已签到' : '已保存',
      );
    },
    onError: (error: unknown) => toast.error(getErrorMessage(error, '施工操作失败')),
  });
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
          url: result.data.download_url,
          filePath: result.data.file_path ?? path,
        },
      };
    },
    retry: false,
    onSuccess: ({ category, file }) => {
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
  const update = (next: ConstructionDraft) => {
    setDraft(next);
    setDirty(true);
  };
  const sign = () => {
    if (!doc?.appointmentAt) {
      toast.error('请先填写预约上门时间');
      return;
    }
    if(reviewSceneId){if(reviewGps==='failure'){toast.error('评审模拟定位失败；未写入签到');return;}mutation.mutate({action:'sign',revision:doc.revision,longitude:0,latitude:0});return;}
    if (!navigator.geolocation) {
      toast.error('当前环境不支持定位');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        mutation.mutate({
          action: 'sign',
          revision: doc.revision,
          longitude: position.coords.longitude,
          latitude: position.coords.latitude,
        }),
      () => toast.error('定位失败，请授权后重试'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
    );
  };
  if (query.isLoading)
    return (
      <div className="space-y-3">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  if (query.isError || !doc || !draft)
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
  const busy = mutation.isPending || upload.isPending;
  const submitErrors=constructionSubmitErrors(doc,draft);
  const qrBlock = (
    <div className="space-y-3 text-sm">
      {doc.state.completedAt ? <p>施工执行已完成</p> : null}
      {doc.needsCustomer ? (
        <>
          <p>请客户扫码提交验收信息。</p>
          {qr ? (
            <Image src={qr} width={240} alt="客户验收二维码" />
          ) : (
            <p>{token ? '二维码生成中' : '完工影像提交成功后生成验收二维码'}</p>
          )}
          <p>
            客户验收：
            {doc.state.customerReceivedAt
              ? `已提交（${formatDateTime(doc.state.customerReceivedAt)}）`
              : '尚未提交'}
          </p>
        </>
      ) : (
        <p>
          {doc.state.submittedAt
            ? '施工资料已提交。客户验收由对应验收责任人办理。'
            : '本施工工单不承担客户扫码验收。'}
        </p>
      )}
      <Button variant="outline" onClick={() => void query.refetch()}>
        刷新结果
      </Button>
    </div>
  );
  return (
    <section className="space-y-5 rounded-xl border bg-background p-5">
      <h2 className="font-semibold">施工执行情况</h2>
      <nav aria-label="施工服务进度" className="flex gap-2 overflow-x-auto">
        {CONSTRUCTION_STEPS.filter(
          ([value]) => value !== 'customer' || doc.needsCustomer || doc.state.submittedAt,
        ).map(([value, label], index) => (
          <Button
            key={value}
            size="sm"
            variant={stage === value ? 'default' : 'outline'}
            aria-pressed={stage === value}
            disabled={
              (value === 'sign' && !doc.appointmentAt) ||
              (value !== 'appointment' && value !== 'sign' && !signed)
            }
            onClick={() => setStage(value)}
          >
            {index + 1}. {label}
          </Button>
        ))}
      </nav>
      {stage === 'appointment' ? (
        <div className="space-y-3">
          <p className="text-sm">
            预约上门时间：{doc.appointmentAt ? formatDateTime(doc.appointmentAt) : '尚未填写'}
          </p>
          {!locked && !signed ? (
            <>
              <Calendar mode="single" selected={date} onSelect={setDate} />
              <label className="block text-sm">
                预约上门时间
                <Input
                  aria-label="预约上门时间"
                  type="time"
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                />
              </label>
              <Button
                disabled={busy || !date || !/^\d{2}:\d{2}$/.test(time)}
                onClick={() => {
                  if (!date) return;
                  const value = new Date(date);
                  const [hour, minute] = time.split(':').map(Number);
                  value.setHours(hour, minute, 0, 0);
                  mutation.mutate({
                    action: 'appointment',
                    revision: doc.revision,
                    appointmentAt: value.toISOString(),
                  });
                }}
              >
                保存预约上门时间
              </Button>
            </>
          ) : null}
        </div>
      ) : null}
      {stage === 'sign' ? (
        <div className="space-y-3">
          {signed ? (
            <>
              <p className="text-emerald-700">已签到</p>
              <p>实际进场时间：{formatDateTime(doc.state.signIn?.time ?? ticket.checkinAt)}</p>
              {doc.state.signIn ? (
                <p>
                  经纬度：{doc.state.signIn.longitude}，{doc.state.signIn.latitude}
                </p>
              ) : null}
            </>
          ) : (
            <Button disabled={busy || locked || !doc.appointmentAt} onClick={sign}>
              点击签到
            </Button>
          )}
        </div>
      ) : null}
      {stage === 'execution' || stage === 'finish' ? (
        <div className="space-y-5">
          {doc.requirements
            .filter((rule) => rule.stage === stage)
            .map((rule) => (
              <section key={rule.key} className="space-y-2 rounded-md border p-3">
                <h3 className="text-sm font-medium">{rule.label}</h3>
                <p className="text-xs text-muted-foreground">
                  已上传 {draft.files[rule.key]?.length ?? 0} 张；需上传 {rule.min}–{rule.max} 张
                </p>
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
                    type="file"
                    aria-label={rule.label}
                    accept="image/*"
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
          {stage === 'execution' ? (
            <>
              <h3 className="font-medium">隐蔽工程随工记录表</h3>
              {draft.hiddenRecords.map((record, index) => (
                <div key={index} className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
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
              {!locked ? (
                <Button
                  disabled={busy}
                  variant="outline"
                  onClick={() =>
                    mutation.mutate({ action: 'progress', revision: doc.revision, draft })
                  }
                >
                  保存当日进度
                </Button>
              ) : null}
              {doc.state.progress.map((entry, index) => (
                <p key={index} className="text-sm">
                  {formatDateTime(entry.time)}：{entry.pct}% {entry.note}
                </p>
              ))}
            </>
          ) : null}
          {!doc.requirementsReady ? (
            <p className="text-sm text-muted-foreground">施工清单逐项校验待接入，可先保存资料。</p>
          ) : null}

        </div>
      ) : null}
      {!readOnly&&!doc.state.submittedAt&&<div className="space-y-2 border-t pt-4"><div className="flex gap-3"><Button variant="outline" disabled={locked||busy||!signed} onClick={()=>mutation.mutate({action:'save',revision:doc.revision,draft})}>暂存</Button><Button disabled={locked||busy||!signed||stage!=='finish'||submitErrors.length>0} onClick={()=>mutation.mutate({action:'submit',revision:doc.revision,draft})}>提交</Button></div><p className="text-sm text-muted-foreground">{locked?'当前施工任务不可办理。':!signed?'请先完成预约上门和签到。':stage!=='finish'?'填写施工资料后，请在完工影像节点提交。':submitErrors.length?'请补齐：'+submitErrors.join('、'):''}</p></div>}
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
