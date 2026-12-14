import ConstructionCheckinMap from './ConstructionCheckinMap';
import {locateForCheckin,type CheckinLocation} from './amap-checkin';
import {constructionSubmitErrors} from '@shared/delivery-source/task-submit-validation';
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
const appointmentValue=(value?:string|null)=>value?new Date(new Date(value).getTime()-new Date(value).getTimezoneOffset()*60000).toISOString().slice(0,16):'';

export default function ConstructionExecutionPanel({
  ticket,
  readOnly = false,
  reviewSceneId,reviewGps,reviewAccess=false,
}: {
  ticket: TicketDetail;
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
    refetchInterval: 15000,
  });
  const [stage, setStage] = useState<ConstructionStep>('appointment'),
    [draft, setDraft] = useState<ConstructionDraft | null>(null),
    [dirty, setDirty] = useState(false);
  const [appointment, setAppointment] = useState(''),
    [locating, setLocating] = useState(false),
    [qr, setQr] = useState(''),
    [qrOpen, setQrOpen] = useState(false);
  const [,setCurrentLocation]=useState<CheckinLocation>();
  const doc = query.data,
    signed = Boolean(doc?.state.signIn ? !(doc.state.signIn.longitude===0&&doc.state.signIn.latitude===0) : ticket.checkinAt),
    locked = readOnly || Boolean(doc?.state.submittedAt) || ticket.currentNode !== 'construction';
  useEffect(() => {
    if (doc && !dirty) setDraft(doc.state.draft);
  }, [doc, dirty]);
  useEffect(() => {
    if (!doc) return;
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
  useEffect(()=>{if(doc)setAppointment(appointmentValue(doc.appointmentAt));},[doc?.appointmentAt]);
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
      if(body.action==='appointment')setAppointment(appointmentValue(value.appointmentAt));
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
      if(body.action!=='qr')toast.success(
        body.action === 'save' ? '暂存成功' : body.action === 'submit' ? '提交成功，已进入施工审核' : body.action === 'sign' ? '已签到' : body.action === 'appointment' ? '预约上门时间已自动保存' : '已保存',
      );
    },
    onError: (error: unknown,body) => {if(body.action==='appointment'){setAppointment(appointmentValue(doc?.appointmentAt));toast.error('预约时间未保存，已恢复原时间：'+getErrorMessage(error,'请重试'));}else toast.error(getErrorMessage(error, '施工操作失败'));},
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
          url: result.data.download_url,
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
  const update = (next: ConstructionDraft) => {
    setDraft(next);
    setDirty(true);
  };
  const sign = () => {
    if (!doc?.appointmentAt) {
      toast.error('请先填写预约上门时间');
      return;
    }
    setLocating(true);
    void locateForCheckin().then(location=>{setCurrentLocation(location);mutation.mutate({action:'sign',revision:doc.revision,longitude:location.longitude,latitude:location.latitude});}).catch(error=>toast.error(getErrorMessage(error,'定位失败，请允许定位后重试'))).finally(()=>setLocating(false));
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
  const busy = mutation.isPending || upload.isPending || locating;
  const submitErrors=constructionSubmitErrors(doc,draft);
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
    <section className="space-y-5 rounded-xl border bg-background p-5">
      <h2 className="font-semibold">施工执行情况</h2>{doc.state.review&&<p>施工审核：{doc.state.review.result==='pending'?'待审核':doc.state.review.result==='approved'?'已通过':'不通过：'+doc.state.review.reason}</p>}
      <nav aria-label="施工服务进度" className="flex gap-2 overflow-x-auto">
        {CONSTRUCTION_STEPS.filter(
          ([value]) => value !== 'customer' || doc.needsCustomer,
        ).map(([value, label], index) => (
          <Button
            key={value}
            size="sm"
            variant={stage === value ? 'default' : 'outline'}
            aria-pressed={stage === value}
            onClick={() => setStage(value)}
          >
            {index + 1}. {label}
          </Button>
        ))}
      </nav>
      {stage === 'appointment' ? (
        <div className="space-y-3">
          <label className="block text-sm">预约上门时间<Input aria-label="预约上门时间" type="datetime-local" value={appointment} disabled={busy||locked||signed} onBlur={()=>{if(!appointment)setAppointment(appointmentValue(doc.appointmentAt));}} onChange={event=>{const value=event.target.value;setAppointment(value);if(value&&Number.isFinite(Date.parse(value)))mutation.mutate({action:'appointment',revision:doc.revision,appointmentAt:new Date(value).toISOString()});}}/></label>
        </div>
      ) : null}
      {stage === 'sign' ? (
        <div className="space-y-3">
          <ConstructionCheckinMap autoLocate={!readOnly} saved={signed&&doc.state.signIn?{longitude:doc.state.signIn.longitude,latitude:doc.state.signIn.latitude,address:doc.state.signIn.address}:undefined} onLocated={setCurrentLocation}/>
          {!signed&&doc.state.signIn&&<p className="text-sm">原签到记录为模拟坐标，请补充真实定位；原签到时间保留。</p>}
          {signed ? (
            <>
              <p className="text-emerald-700">已签到</p>
              <p>实际进场时间：{formatDateTime(doc.state.signIn?.time ?? ticket.checkinAt)}</p>
              {doc.state.signIn ? (
                <p>
                  签到地址：{doc.state.signIn.address||'历史记录未保存地址'}<br/>经纬度：{doc.state.signIn.longitude}，{doc.state.signIn.latitude}
                </p>
              ) : null}
            </>
          ) : (
            <Button disabled={busy || locked} onClick={sign}>
              {locating?'正在定位…':mutation.isPending?'正在签到…':doc.state.signIn?'补充签到位置':'点击签到'}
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
                    type="file" className="text-transparent file:text-foreground"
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
      {!readOnly&&!doc.state.submittedAt&&<div className="space-y-2 border-t pt-4"><div className="flex gap-3"><Button variant="outline" disabled={locked||busy} onClick={()=>mutation.mutate({action:'save',revision:doc.revision,draft})}>暂存</Button><Button disabled={locked||busy||!signed||stage!=='finish'||submitErrors.length>0} onClick={()=>mutation.mutate({action:'submit',revision:doc.revision,draft})}>提交</Button></div><p className="text-sm text-muted-foreground">{locked?'当前施工任务不可办理。':!signed?'可先填写和暂存资料，提交前需完成预约上门和签到。':stage!=='finish'?'填写施工资料后，请在完工影像节点提交。':submitErrors.length?'请补齐：'+submitErrors.join('、'):''}</p></div>}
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
