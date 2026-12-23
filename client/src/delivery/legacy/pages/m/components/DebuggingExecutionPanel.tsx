import { deviceGroups, deviceGroupErrors } from '@shared/delivery-source/device-channels';
import { uploadEmployeeAwareFile } from '@client/src/employee-auth/employee-upload';
import { useDebouncedAutoSave } from '@client/src/delivery/legacy/hooks/use-debounced-auto-save';
import { watermarkImageFile } from '@client/src/delivery/legacy/utils/watermark-image';
import { subsystemIdentity } from '@shared/subsystem-display';
import { subsystemChannelVisible } from '@shared/subsystem-management';
import { debuggingReadinessBlocked } from '@shared/delivery-source/debugging-readiness';
import { confirmationImagePattern, pointTime, visitIdAt } from '@shared/delivery-source/debugging-execution';
import { locateForCheckin } from '../../ticket-detail/amap-checkin';
import { useExecutionGuard, type ExecutionGuard } from '../../ticket-detail/useExecutionGuard';
import AppointmentStep from '../../ticket-detail/AppointmentStep';
import { NodeCompletionStatus } from '../../ticket-detail/NodeCompletionStatus';
import {debuggingNodeComplete,debuggingReceiptBlockers,debuggingReceiptErrorText} from '@shared/delivery-source/task-submit-validation';
import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import { deliveryStorageUrl } from '@shared/delivery-source/storage-url';
import { useEffect,useRef,useState, type ReactNode } from 'react';
import { useQuery,useMutation,useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { customerPageUrl as resolveAppUrl } from '@client/src/employee-auth/employee-links';
import QRCode from 'qrcode';import { toast } from 'sonner';
import { DEBUGGING_STEPS,DEBUGGING_TASKS,DEBUGGING_VALUE_FIELDS,DEBUGGING_EVALUATION_RATINGS,debuggingConstructionResults,debuggingSubsystemDescription,type DebuggingDocument,type DebuggingDraft,type DebuggingTask } from '@shared/delivery-source/debugging-execution';
import { subsystemPhotoRules } from '@shared/delivery-source/subsystem-association';
import { getTicketStatusLabel } from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';
import { CustomerEvaluationQr } from '../../ticket-detail/CustomerEvaluationQr';
import { isImageAttachment, TicketAttachment } from '../../ticket-detail/TicketAttachment';import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { ArrivalRecord } from '../../ticket-detail/ArrivalRecord';
import { DebuggingPunchField } from './DebuggingPunchField';
import { Link } from 'react-router-dom';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { DebuggingVisitHistory } from './DebuggingVisitHistory';
import { DebuggingSaveHistory } from './DebuggingSaveHistory';
import ExecutionSaveBar from '../../ticket-detail/ExecutionSaveBar';
import { showConfirm } from '@lark-apaas/client-toolkit';
const templateLabels:Record<string,string>={'0':'出入口','1':'车位引导','2':'路边停车','3':'人行门禁'};
function progressNodesFor(requiresDebugging:boolean):Array<{id:string;label:string;task?:DebuggingTask}>{
 return [
  {id:'appointment',label:'预约上门'},
  ...DEBUGGING_STEPS.filter(([id])=>id==='checkin'&&requiresDebugging).map(([id,label])=>({id,label})),
  ...DEBUGGING_TASKS.filter(([id])=>id!=='acceptance').map(([id,label])=>({id,label,task:id})),
  ...(requiresDebugging?[{id:'return',label:'签退'}]:[]),
  ...DEBUGGING_TASKS.filter(([id])=>id==='acceptance').map(([id,label])=>({id,label,task:id})),
 ];
}
export default function DebuggingExecutionPanel({ticketId,readOnly=false,autoSave=false,reviewSceneId,reviewAccess=false,externalDebug=false,onGuardChange,beforeHistory}:{onGuardChange?:(value:ExecutionGuard)=>void;ticketId:string;readOnly?:boolean;autoSave?:boolean;reviewSceneId?:string;reviewAccess?:boolean;externalDebug?:boolean;beforeHistory?:ReactNode}){
 // reviewAccess：审核群成员经调试审核页进入，数据与审核均走群成员校验的 review 接口，不再使用管理人员接口。
 const endpoint=reviewAccess?'/api/delivery-migrated/debugging/tickets/'+ticketId+'/review-execution':reviewSceneId?'/api/delivery-migrated/review-scenes/'+reviewSceneId+'/task/debugging?role=trainer':null;
 const cache=useQueryClient(),key=['debugging-execution',ticketId,readOnly?'manager':'worker',reviewSceneId,reviewAccess];
 const query=useQuery({queryKey:key,queryFn:async()=>(await http.get<DebuggingDocument>(endpoint??('/api/delivery-migrated/debugging/'+(readOnly?'manager/':'')+'tickets/'+ticketId))).data,retry:false,refetchOnWindowFocus:'always',refetchOnMount:'always',refetchInterval:reviewAccess?false:query=>{const d=query.state.data;return d?.canEdit===false||(d&&debuggingReadinessBlocked(d))||(d?.state.customerToken&&!d.state.customerAt)?10000:false;}});
 const [draft,setDraft]=useState<DebuggingDraft>({values:{},files:{}}),[dirty,setDirty]=useState(false),[step,setStep]=useState('service'),[task,setTask]=useState<DebuggingTask>('inspection'),[busy,setBusy]=useState(false),[qr,setQr]=useState(''),[note,setNote]=useState('');
 const [punchingAction,setPunchingAction]=useState<'depart'|'sign'|'checkout'|'return'|null>(null);
 const [reloading,setReloading]=useState(false);
 const [summary,setSummary]=useState('');
 const [receiptErrors,setReceiptErrors]=useState<Array<{key:string;task?:DebuggingTask;label:string;errors:string[]}>>([]);
 const [projectDevices,setProjectDevices]=useState<Array<{id:string;sn:string;name:string;model:string|null;partsBom:string|null;projectName:string|null}>>([]);
 const [deviceDialog,setDeviceDialog]=useState<'scan'|'manual'|null>(null),[deviceSn,setDeviceSn]=useState(''),[deviceBusy,setDeviceBusy]=useState(false);
 const scanVideo=useRef<HTMLVideoElement|null>(null),scanStream=useRef<MediaStream|null>(null);
 const pendingSave=useRef<{key:string;requestId:string;revision:number}|null>(null);
 const qrAttempted=useRef(false);
 const editRevision=useRef<number|null>(null);
 const [locationError,setLocationError]=useState<{action:'depart'|'sign'|'checkout'|'return';message:string}|null>(null);
 const [preview,setPreview]=useState<{scope:string;location:Awaited<ReturnType<typeof locateForCheckin>>;at:number}>();
 const [previewError,setPreviewError]=useState('');
 const [locating,setLocating]=useState(false);
 const checkoutRevision=useRef<number|null>(null);
 const [checkoutError,setCheckoutError]=useState('');
 const [checkoutOpen,setCheckoutOpen]=useState(false),[checkoutFile,setCheckoutFile]=useState<File|null>(null);
 const [highlightNode,setHighlightNode]=useState<string|null>(null);
 const stepNav=useRef<HTMLElement>(null);
 const highlightTimer=useRef<number|null>(null);
 const autoJumpRef=useRef(false);
 const initializedTicket=useRef(''),currentNodeRef=useRef('appointment'),completionRef=useRef<Record<string,boolean>|null>(null);
 const doc=query.data,state=doc?.state,active=state?.visits.at(-1);
 const revisionRef=useRef(0);revisionRef.current=doc?.revision??revisionRef.current;
 const draftRef=useRef(draft);draftRef.current=draft;
 const locationScope=JSON.stringify([ticketId,step,checkoutOpen,active?.at,active?.outAt,doc?.revision]);
 useEffect(()=>{setPreview(undefined);setPreviewError('');},[locationScope]);
 const checkoutAt=active?pointTime(active,'checkout'):null;
 const returnedAt=active?pointTime(active,'returned'):null;
 const requiresDebugging=normalizeDebugMode(doc?.fields.debugMode)==='onsite';
 currentNodeRef.current=step==='service'?task:step;
 function pulseNode(id:string){
  setHighlightNode(id);
  if(highlightTimer.current)window.clearTimeout(highlightTimer.current);
  highlightTimer.current=window.setTimeout(()=>setHighlightNode(null),2000);
 }
 useEffect(()=>()=>{if(highlightTimer.current)window.clearTimeout(highlightTimer.current);},[]);
 useEffect(()=>{
  const nav=stepNav.current,selected=nav?.querySelector<HTMLElement>('[aria-current="step"]');
  if(!nav||!selected)return;
  const navRect=nav.getBoundingClientRect(),selectedRect=selected.getBoundingClientRect();
  nav.scrollLeft+=selectedRect.left-navRect.left-(nav.clientWidth-selected.clientWidth)/2;
  if(autoJumpRef.current){autoJumpRef.current=false;nav.scrollIntoView({behavior:'smooth',block:'start'});}
 },[step,task,doc?.fields.debugMode]);
 useEffect(()=>{if(doc&&!dirty)setDraft(doc.state.draft);},[doc,dirty]);
 useEffect(()=>{
  if(!doc||!state||initializedTicket.current===ticketId)return;
  initializedTicket.current=ticketId;
  completionRef.current=null;
  if(requiresDebugging&&state.receiptAt&&state.visits.length&&(state.customerAt||active?.outAt))setStep('return');
  else if(state.receiptAt){setStep('service');setTask('acceptance');}
  else if(!state.appointmentAt)setStep('appointment');
  else if(requiresDebugging&&(!active||active.outAt)){
   setStep(active?.closedBySave?'checkin':active?.outAt&&!returnedAt?'return':'checkin');
  }
 },[doc,state,ticketId,requiresDebugging,active,returnedAt]);
 useEffect(()=>{
  if(!doc||!draft)return;
  if(!dirty&&draft!==doc.state.draft)return;
  const nodes=progressNodesFor(requiresDebugging);
  const current:Record<string,boolean>={};
  for(const node of nodes)current[node.id]=debuggingNodeComplete(doc,draft,node.id);
  const previous=completionRef.current;
  completionRef.current=current;
  if(!previous)return;
  const index=nodes.findIndex(node=>node.id===currentNodeRef.current);
  if(index<0)return;
  const node=nodes[index];
  if(previous[node.id]===false&&current[node.id]){
   const next=nodes[index+1];
   if(next){autoJumpRef.current=true;pulseNode(next.id);if(next.task){setStep('service');setTask(next.task);}else setStep(next.id);}
  }
 },[doc,draft,dirty,requiresDebugging]);
 useEffect(()=>{let live=true;if(!doc?.fields.projectId){setProjectDevices([]);return;}void http.get<typeof projectDevices>(`/api/delivery-migrated/debugging/tickets/${ticketId}/project-devices`).then(response=>{if(live)setProjectDevices(response.data);}).catch(()=>{if(live)setProjectDevices([]);});return()=>{live=false;};},[ticketId,doc?.fields.projectId,doc?.revision]);
 useEffect(()=>{
  if(deviceDialog!=='scan')return;
  let cancelled=false,frame=0;
  const stop=()=>{cancelled=true;if(frame)cancelAnimationFrame(frame);scanStream.current?.getTracks().forEach(track=>track.stop());scanStream.current=null;if(scanVideo.current)scanVideo.current.srcObject=null;};
  const start=async()=>{
   const Detector=(window as Window & {BarcodeDetector?:new (options?:{formats:string[]})=>{detect:(source:HTMLVideoElement)=>Promise<Array<{rawValue?:string}>>}}).BarcodeDetector;
   if(!Detector||!navigator.mediaDevices?.getUserMedia)return;
   try{
    const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
    if(cancelled){stream.getTracks().forEach(track=>track.stop());return;}
    scanStream.current=stream;if(scanVideo.current){scanVideo.current.srcObject=stream;await scanVideo.current.play();}
    const detector=new Detector({formats:['qr_code']});
    const tick=async()=>{if(cancelled||!scanVideo.current)return;try{const result=await detector.detect(scanVideo.current);const raw=result[0]?.rawValue?.trim();if(raw){setDeviceSn(raw);toast.success('已识别二维码，请确认绑定');return;}}catch{}frame=requestAnimationFrame(()=>void tick());};
    frame=requestAnimationFrame(()=>void tick());
   }catch{toast.error('无法打开摄像头，请手动输入设备编码');}
  };
  void start();
  return stop;
 },[deviceDialog]);
 useEffect(()=>{let live=true;setQr('');if(state?.customerToken)void QRCode.toDataURL(resolveAppUrl('/delivery/m/debugging-acceptance/'+ticketId+'/'+state.customerToken),{width:220,margin:2}).then(v=>{if(live)setQr(v);}).catch(()=>toast.error('二维码生成失败'));return()=>{live=false;};},[state?.customerToken,ticketId]);
 const sending = useRef(false);
 const mutation=useMutation({onSettled:()=>{sending.current=false;},mutationFn:async(body:Record<string,unknown>)=>(await http.post<DebuggingDocument>(endpoint??('/api/delivery-migrated/debugging/'+(body.action==='review'?'manager/tickets/'+ticketId+'/review':'tickets/'+ticketId)),body.action==='review'?{revision:body.revision,approve:body.approve,note:body.note}:body)).data,onSuccess:async(d,body)=>{
  if(body.action==='appointment') await cache.cancelQueries({queryKey:key});
  if ('draft' in body) { editRevision.current=null;setDirty(false); setDraft(d.state.draft); }
  if(body.action==='save'){pendingSave.current=null;setSummary('');}
  if(body.action==='save'&&body.endVisit)setStep('checkin');
  if(body.action==='temporary'){setCheckoutOpen(false);setCheckoutFile(null);setStep('checkin');}
  cache.setQueryData(key,d);
  if(body.action==='save')await query.refetch();
  await Promise.all([cache.invalidateQueries({queryKey:['ticket',ticketId]}),cache.invalidateQueries({queryKey:['m-ticket',ticketId]}),cache.invalidateQueries({queryKey:['m-delivery-list']}),cache.invalidateQueries({queryKey:['m-tickets']}),cache.invalidateQueries({queryKey:['my-work']})]);if(!['appointment','qr'].includes(String(body.action)))toast.success(body.action==='save'?(body.endVisit?'已暂存，下次到访需重新填写出发、到场、签退、回到驻点时间':'进度已保存'):body.action==='task'?'当前任务已完成':body.action==='receipt'?'回单已提交':body.action==='temporary'?'暂存签退成功':body.action==='checkout'?'签退成功':body.action==='sign'?'已签到':body.action==='depart'?'已出发打卡':body.action==='return'?'已回到驻点':'操作成功');}, onError:(e,body)=>{if(body.action==='sign'||body.action==='correctArrival'||body.action==='checkout'||body.action==='return')void query.refetch();if(body.action!=='appointment'&&body.action!=='qr')toast.error(getErrorMessage(e,'调试操作失败'));}});
 const autoEditable=!readOnly&&!!doc?.canEdit&&!['closed','cancelled'].includes(doc?.status??'')&&normalizeDebugMode(doc?.fields.debugMode)==='onsite';
 const auto=useDebouncedAutoSave<DebuggingDraft>({
  enabled:autoSave&&autoEditable,
  dirty,
  value:draft,
  busy:busy||mutation.isPending,
  delayMs:1000,
  save:async value=>{
   const response=await http.post<DebuggingDocument>(endpoint??('/api/delivery-migrated/debugging/tickets/'+ticketId),{action:'autosave',revision:editRevision.current??revisionRef.current,draft:value});
   return response.data;
  },
  onSaved:(result,sent,latest)=>{
   const value=result as DebuggingDocument;
   editRevision.current=null;
   revisionRef.current=value.revision;
   const keepLocal=JSON.stringify(latest)!==JSON.stringify(sent);
   cache.setQueryData<DebuggingDocument>(key,{...value,state:{...value.state,draft:keepLocal?latest:value.state.draft}});
   setDirty(keepLocal);
  },
 });
 useEffect(()=>{
  if(!doc||!state||reviewAccess||state.customerToken||state.customerAt||qrAttempted.current||mutation.isPending)return;
  qrAttempted.current=true;
  mutation.mutate({action:'qr',revision:revisionRef.current});
 },[doc,state,reviewAccess,mutation.isPending]);
 useExecutionGuard(!!summary || dirty, busy || mutation.isPending, onGuardChange);
 if(query.isLoading)return <p>正在读取调试资料…</p>;
 if(!doc||!state)return <div className="rounded-xl border p-4"><p>{getErrorMessage(query.error,'调试资料读取失败')}</p><Button disabled={query.isFetching} onClick={()=>void query.refetch()}>{query.isFetching?'正在重试…':'重试'}</Button></div>;
 if(!requiresDebugging)return <section className="space-y-3 rounded-xl border bg-background p-4"><h3 className="font-semibold">调试执行情况</h3><p>{normalizeDebugMode(doc.fields.debugMode)==='none'?'本工单无需调试，调试任务已跳过。':'调试要求未确认，当前不可办理。'}</p></section>;
 const editable=!readOnly&&doc.canEdit&&!['closed','cancelled'].includes(doc.status);
 const readinessBlocked = debuggingReadinessBlocked(doc);
 const constructionApplicable = doc.inspectionContext?.checklistStatus !== 'not_applicable';
 const confirmations=[
  ...(doc.saves??[]).map(save=>({at:save.at,files:save.draft.files.constructionConfirmation??[],kind:'暂存'})),
  ...(state.receiptConfirmations??[]).map(entry=>({...entry,kind:'回单'})),
 ].filter(entry=>entry.files.length).sort((a,b)=>b.at.localeCompare(a.at));
 const needsCheckin = requiresDebugging&&(!active||!!active.outAt);
 const subsystemIds=doc.fields.values.subsystemIds;
 const operatorInfo=(doc.fields.values.operatorInfo??'').trim();
 const missingPreparation=[
  !doc.fields.projectId?.trim()?'关联项目':'',
  !externalDebug&&!subsystemIds.length?'关联子系统':'',
  !operatorInfo?'运营/使用方':'',
 ].filter(Boolean);
 const associationErrors = doc.fields.values.subsystemIds.flatMap(id => {
   const subsystem = doc.fields.subsystems.find(item => item.id === id);
   return subsystem ? subsystemPhotoRules(subsystem).errors.map(error => subsystemIdentity(subsystem) + '：' + error) : ['关联的子系统档案不可用'];
 });
 const currentDeviceFileKeys=new Set(doc.fields.subsystems.flatMap(deviceGroups).flatMap(g=>g.photos.map(r=>r.fileKey)));
 const preservedTemplateFiles=Object.entries(draft.files).filter(([key])=>key.startsWith('sub:')&&!currentDeviceFileKeys.has(key)).flatMap(([,files])=>files);
 const processing = mutation.isPending || busy;
 const canSaveDraft = !!active && !active.closedBySave && !state.pendingDeparture && !!checkoutAt;
 const canPunchExit = !readOnly && !['closed','cancelled'].includes(doc.status) && !!active && !active.closedBySave && !state.pendingDeparture && (editable || !!state.receiptAt);
 const punchStep = step === 'checkin' || step === 'return';
 const locked=!editable||processing;
 const lockedReason = !editable ? (state.receiptAt?'调试回单已提交，当前只可查看':'当前记录仅可查看') : processing ? '正在处理，请稍候' : '';
 const associationPath='/delivery/associate/'+ticketId;
 const markDirty=()=>{editRevision.current??=revisionRef.current;setDirty(true);};
 const stale=editRevision.current!==null&&editRevision.current!==doc.revision;
 const command=async(body:Record<string,unknown>)=>{
  if(sending.current || mutation.isPending)return;
  sending.current=true;
  if(autoSave)await auto.flush();
  mutation.mutate({...body,revision:'draft' in body ? editRevision.current??revisionRef.current : revisionRef.current});
 };
 const submitReceipt = async () => {
  if (!editable || mutation.isPending || busy || sending.current) return;
  const blockers=debuggingReceiptBlockers(doc,draft);
  if(blockers.length){
   setReceiptErrors(blockers);
   toast.error(debuggingReceiptErrorText(blockers));
   return;
  }
  setReceiptErrors([]);
  sending.current=true;
  setBusy(true);
  try {
   if(autoSave)await auto.flush();
   let latest=doc;
   if(dirty||summary.trim())latest=await mutation.mutateAsync({
    action:'save',draft:draftRef.current,summary,requestId:crypto.randomUUID(),revision:editRevision.current??revisionRef.current,
   });
   await mutation.mutateAsync({action:'receipt',revision:latest.revision});
  } catch {
   // 统一由 mutation 展示错误；失败后停止后续步骤，保留已经保存的资料。
  } finally {
   sending.current=false;
   setBusy(false);
  }
 };
 const value=(name:string)=>draft.values[name]??'';
 const update=(name:string,v:string)=>{setDraft(d=>({...d,values:{...d.values,[name]:v}}));markDirty();};
 const field=(name:string,label?:string,placeholder?:string)=>{const rule=DEBUGGING_VALUE_FIELDS[name],title=label??rule?.label??name,options=name==='constructionResult'?debuggingConstructionResults(doc.inspectionContext):rule?.options;const blur=()=>{if(autoSave)void auto.flush();};return <label key={name} className="block space-y-1 text-sm"><span>{title}</span>{!editable?<p className="whitespace-pre-wrap">{value(name)||'未填写'}</p>:options?<select className="w-full rounded border bg-background p-2" value={value(name)} disabled={locked} onChange={e=>update(name,e.target.value)} onBlur={blur}><option value="">请选择</option>{options.map(v=><option key={v}>{v}</option>)}</select>:rule?.type==='textarea'||name.startsWith('subsystem:')?<Textarea placeholder={placeholder??rule?.placeholder} value={value(name)} disabled={locked} onChange={e=>update(name,e.target.value)} onBlur={blur}/>:<Input type={rule?.type??'text'} placeholder={placeholder??rule?.placeholder} value={value(name)} disabled={locked} onChange={e=>update(name,e.target.value)} onBlur={blur}/>}</label>;};
 const upload=async(file:File)=>{const prepared=await watermarkImageFile(file);const path='debugging/'+ticketId+'/'+crypto.randomUUID()+'-'+prepared.name.replace(/[^\p{L}\p{N}._-]/gu,'_'),result=await uploadEmployeeAwareFile(prepared,path);if(result.error!==null)throw result.error;if(!result.data?.download_url)throw Error('上传未返回地址');return {name:prepared.name,url:deliveryStorageUrl(result.data.download_url,window.location.origin),filePath:result.data.file_path??path};};
 const refreshProjectDevices=async()=>{const response=await http.get<typeof projectDevices>(`/api/delivery-migrated/debugging/tickets/${ticketId}/project-devices`);setProjectDevices(response.data);};
 const bindProjectDevice=async()=>{const sn=deviceSn.trim();if(!sn)return;setDeviceBusy(true);try{await http.post(`/api/delivery-migrated/debugging/tickets/${ticketId}/project-devices`,{sn});await refreshProjectDevices();setDeviceSn('');setDeviceDialog(null);toast.success('设备绑定成功');}catch(error){toast.error(getErrorMessage(error,'设备绑定失败'));}finally{setDeviceBusy(false);}};
 const unbindProjectDevice=async(deviceId:string)=>{if(!await showConfirm('确定解绑这台项目设备吗？'))return;setDeviceBusy(true);try{await http.post(`/api/delivery-migrated/debugging/tickets/${ticketId}/project-devices/${deviceId}/unbind`);await refreshProjectDevices();toast.success('设备解绑成功');}catch(error){toast.error(getErrorMessage(error,'设备解绑失败'));}finally{setDeviceBusy(false);}};

 const uploadFiles=async(name:string,selected:File[],max:number)=>{
  if(!selected.length||locked)return;
  if(selected.length+(draft.files[name]?.length??0)>max){toast.error('超出附件数量上限');return;}
  setBusy(true);
  try{
   const added=await Promise.all(selected.map(upload));
   setDraft(current=>({...current,files:{...current.files,[name]:[...(current.files[name]??[]),...added]}}));
   markDirty();
  }catch(error){toast.error(getErrorMessage(error,'上传失败'));}
  finally{setBusy(false);}
 };

 const fileInput=(name:string,label:string,max:number,imagesOnly=false)=><Input aria-label={label} type="file" multiple accept={imagesOnly?'image/*':undefined} disabled={locked} className={['debugInspection','training'].includes(name)?'sr-only':undefined} onChange={event=>{const selected=Array.from(event.target.files??[]);event.target.value='';void uploadFiles(name,selected,max);}}/>;
 const files=(name:string,label:string,min=0,max=30,hint='')=><section key={name} className="space-y-2 rounded-lg border p-3"><div className="flex justify-between text-sm"><span>{label}</span><span>已上传 {draft.files[name]?.length??0} 份</span></div>{min>0&&<p className="text-xs text-muted-foreground">{name==='debugInspection'?'支持附件和图片，合计至少 1 份，最多 30 份':`需上传 ${min}–${max} 份`}</p>}{hint&&<p className="text-xs text-muted-foreground">{hint}</p>}<div className="ticket-attachment-grid compact-ticket-attachment-grid grid grid-cols-2 gap-2">{(draft.files[name]??[]).map((f,i)=><div className="min-w-0 rounded-md border bg-muted/20 p-2" key={f.filePath}><TicketAttachment name={f.name} url={f.url} removeDisabled={locked} onRemove={editable&&isImageAttachment(f.name,f.filePath)?()=>{setDraft(d=>({...d,files:{...d.files,[name]:d.files[name].filter((_,j)=>j!==i)}}));markDirty();}:undefined}/>{editable&&!isImageAttachment(f.name,f.filePath)&&<Button variant="ghost" disabled={locked} onClick={()=>{setDraft(d=>({...d,files:{...d.files,[name]:d.files[name].filter((_,j)=>j!==i)}}));markDirty();}}>移除</Button>}</div>)}</div>{editable&&(['debugInspection','training'].includes(name)?<div className="flex flex-wrap gap-3">{[false,true].map(imagesOnly=><Button key={String(imagesOnly)} asChild variant="outline" className="min-h-11 cursor-pointer focus-within:ring-2" aria-disabled={locked}><label>{imagesOnly?'上传图片':'上传文件'}{fileInput(name,label+(imagesOnly?'：上传图片':'：上传文件'),max,imagesOnly)}</label></Button>)}</div>:fileInput(name,label,max))}</section>;

 const currentPhotos=draft.files.constructionConfirmation??[];
 const addConfirmationPhotos=async(selected:File[])=>{
  if(!selected.length||locked)return;
  if(selected.some(file=>!confirmationImagePattern.test(file.name)||(file.type&&!file.type.startsWith('image/')))){
   toast.error('施工确认表仅支持图片');return;
  }
  if(currentPhotos.length+selected.length>100){toast.error('本次最多上传100张图片');return;}
  setBusy(true);
  try{
   const added=await Promise.all(selected.map(upload));
   setDraft(d=>({...d,files:{...d.files,constructionConfirmation:[...(d.files.constructionConfirmation??[]),...added]}}));
   markDirty();
  }catch(err){toast.error(getErrorMessage(err,'施工确认表上传失败'));}finally{setBusy(false);}
 };


 const saveVisit=async(checkout=false)=>{
  if(locked||sending.current)return;
  if(!checkout&&!canSaveDraft){toast.error('请先完成签退后再暂存');return;}
  if(autoSave)await auto.flush();
  const lastSave=doc.saves?.at(-1);
  if(checkout&&!dirty&&!summary.trim()&&lastSave?.visitId===visitIdAt(state,state.visits.length-1)&&lastSave.requestRevision===revisionRef.current-1){
   checkoutRevision.current=revisionRef.current;setCheckoutError('');setCheckoutFile(null);setCheckoutOpen(true);return;
  }
  const revision=editRevision.current??revisionRef.current;
  const latestDraft=draftRef.current;
  const key=JSON.stringify([ticketId,summary,latestDraft,revision]);
  if(pendingSave.current?.key!==key)pendingSave.current={key,requestId:crypto.randomUUID(),revision};
  sending.current=true;setCheckoutError('');setCheckoutFile(null);
  try{
   const saved=await mutation.mutateAsync({action:'save',draft:latestDraft,summary,requestId:pendingSave.current.requestId,revision,endVisit:!checkout});
   if(checkout){checkoutRevision.current=saved.revision;setCheckoutOpen(true);}
  }catch{/* 保存失败由 mutation 展示错误，不打开签退页。 */}
 };
 const refreshLocation=async()=>{
  if(processing||sending.current)return;
  sending.current=true;setBusy(true);setLocating(true);setPreview(undefined);setPreviewError('');setLocationError(null);
  try{
   const location=await locateForCheckin();
   setPreview({scope:locationScope,location,at:Date.now()});
  }catch(error){setPreviewError(getErrorMessage(error,'定位失败，请重试'));}
  finally{sending.current=false;setBusy(false);setLocating(false);}
 };
 const currentLocation=()=>preview?.scope===locationScope&&Date.now()-preview.at<60_000 ? preview.location : locateForCheckin();
 const relocateControl=<div className="space-y-1">
  <Button type="button" variant="outline" disabled={processing} onClick={()=>void refreshLocation()}>{locating?'正在定位…':'重新定位'}</Button>
  {preview?.scope===locationScope&&<p role="status" className="text-sm text-muted-foreground">当前位置：{preview.location.address}</p>}
  {previewError&&<p role="alert" className="text-sm text-destructive">{previewError}</p>}
 </div>;
 const confirmCheckout=async()=>{
  if(!checkoutFile||processing||sending.current)return;
  sending.current=true;
  setCheckoutError('');setBusy(true);
  try{
   const {longitude,latitude}=await currentLocation();
   const uploaded=await upload(checkoutFile);
   await mutation.mutateAsync({action:'temporary',longitude,latitude,file:uploaded,revision:checkoutRevision.current});
  }catch(err){
   setCheckoutError(getErrorMessage(err,err instanceof Error?err.message:'签退失败，请重试。'));
   const latest=await query.refetch();
   if(latest.data && (latest.data.state.visits.at(-1)?.outAt||latest.data.revision!==checkoutRevision.current)){setCheckoutOpen(false);setCheckoutFile(null);setStep('checkin');}
  }
  finally{sending.current=false;setBusy(false);}
 };
 const punch=async(action:'depart'|'sign'|'checkout'|'return')=>{
  if(processing||sending.current)return;
  setLocationError(null);setPunchingAction(action);setBusy(true);sending.current=true;
  try{
   if(autoSave)await auto.flush();
   const {longitude,latitude}=await (action==='sign'||action==='checkout'||action==='return'?currentLocation():locateForCheckin());
   await mutation.mutateAsync({action,revision:revisionRef.current,longitude,latitude,...(action==='return'||action==='checkout'?{visitId:visitIdAt(state,state.visits.length-1)}:{})});
  }catch(error){setLocationError({action,message:getErrorMessage(error,error instanceof Error?error.message:'定位失败，请重试')});}
  finally{setPunchingAction(null);setBusy(false);sending.current=false;}
 };
 const correctPunch=async(point:'departure'|'arrival'|'checkout'|'returned',visitIndex:number,recordedAt:string,value:{actualAt:string;longitude:number;latitude:number;address:string})=>{
  if(autoSave)await auto.flush();
  await mutation.mutateAsync({action:'correctPunch',revision:revisionRef.current,point,visitIndex,recordedAt,...value});
 };
 function goToTask(id: DebuggingTask){
   setStep('service');
   setTask(id);
 }
 const arrival = (index: number) => {
   const visit = state.visits[index];
   if(visit.arrivalSource==='manual')return <p>人工补录到场 · {new Date(visit.at).toLocaleString()} · 无当时定位</p>;
   return <ArrivalRecord key={ticketId + visit.at} recordedAt={visit.at} visitIndex={index} revision={doc.revision}
     history={visit.arrivalHistory} address={visit.address} />;
 };
 const progressNodes=progressNodesFor(requiresDebugging);
 const managerReview=readOnly&&!reviewAccess&&doc.debuggingStatus==='pending_internal_acceptance'&&<div className="space-y-2"><Textarea aria-label="审核意见或退回原因" value={note} onChange={e=>setNote(e.target.value)}/><Button disabled={mutation.isPending} onClick={()=>command({action:'review',approve:true,note})}>{mutation.isPending?'处理中…':'审核通过'}</Button><Button variant="outline" disabled={mutation.isPending||!note.trim()} onClick={()=>command({action:'review',approve:false,note})}>{mutation.isPending?'处理中…':'退回整改'}</Button></div>;
 return <section className="min-w-0 space-y-4 rounded-xl border bg-background p-4 [overflow-wrap:anywhere]">
  <h3 className="font-semibold">调试执行情况</h3>
  {state.receiptAt ? <p className="text-sm text-emerald-700">调试回单已提交</p> :
    !editable && <p className="text-sm text-muted-foreground">{doc.assistHoursStaffId&&!readOnly?'协助调试人员无需填写调试执行资料，请在客户端协助任务中登记执行工时。':'当前调试资料仅可查看。'}</p>}
  {(busy || mutation.isPending) && <p role="status" className="text-sm">{mutation.isPending ? '正在保存操作结果…' : '正在处理，请稍候…'}</p>}
  {mutation.isError && <p role="alert" className="text-sm text-destructive">{getErrorMessage(mutation.error,'操作失败，请重试')}</p>}
  {doc.debuggingStatus&&<p className="text-sm">节点状态：{getTicketStatusLabel(doc.debuggingStatus,'delivery','debugging')}</p>}
  {externalDebug&&!punchStep&&readinessBlocked&&!state.receiptAt&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">调试准备由内部人员补齐后继续办理。</p>}

  {missingPreparation.length>0 && editable && <section aria-label="调试准备待补项" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
    <p>调试准备待补齐：{missingPreparation.join('、')}。</p>
    <Button asChild className="w-full min-h-11"><Link to={associationPath}>前往关联页补齐</Link></Button>
  </section>}
  {!!doc.templateChanges?.length && <section aria-label="设备调试模板变更" className="space-y-1 rounded-lg border border-amber-300 p-3 text-sm text-amber-900">
   <p>设备调试资料现按软件系统选择模板。以下子系统的要求已变化，原附件保留，请核对本页资料后重新提交设备调试。</p>
   {doc.templateChanges.map(change=><p key={change.subsystemId}>{change.name}：{change.previous.map(value=>templateLabels[value]??value).join('、')||'未确定'} → {change.current.map(value=>templateLabels[value]??value).join('、')||'待补档'}</p>)}
  </section>}
  {!!preservedTemplateFiles.length && <details className="space-y-2 rounded-lg border p-3">
   <summary className="text-sm font-medium">原模板保留附件（{preservedTemplateFiles.length}份）</summary>
   <p className="text-xs text-muted-foreground">这些附件已保留在原记录中，可继续查看。当前设备调试按软件系统对应的资料要求核对。</p>
   {preservedTemplateFiles.map(file=><div key={file.filePath} className="py-1"><TicketAttachment name={file.name} url={file.url}/></div>)}
  </details>}
  {dirty&&<p role="status" className="text-sm text-amber-700">{autoSave ? '修改待自动保存' : '当前修改尚未保存。'}</p>}
  <nav ref={stepNav} aria-label="服务进度，可左右滑动" className="work-steps debugging-steps grid scroll-mt-16 grid-cols-4 gap-1 pb-1">
   {progressNodes.map((node,index)=>{
    const current=step==='service'?task:step;
    const selected=current===node.id;
    const completed=debuggingNodeComplete(doc,draft,node.id);
    return <Button key={node.id} variant="ghost" aria-current={selected?'step':undefined} data-highlighted={highlightNode===node.id?'true':undefined}
     disabled={processing} className="flex h-auto min-h-24 min-w-0 flex-col gap-1 whitespace-normal px-1 py-2 text-xs"
     onClick={()=>{if(highlightTimer.current){window.clearTimeout(highlightTimer.current);highlightTimer.current=null;}setHighlightNode(null);if(node.task)goToTask(node.task);else setStep(node.id);}}>
     <span className={'step-index flex size-7 items-center justify-center rounded-full text-sm '+(selected?'bg-primary text-primary-foreground':completed?'bg-emerald-100 text-emerald-700':'bg-muted text-muted-foreground')}>{completed?'✓':index+1}</span>
     <span className={'node-label ' + (selected?'text-primary':'text-muted-foreground')}>{node.label}</span>
     <NodeCompletionStatus complete={completed} />
    </Button>;
   })}
  </nav>
  {state.reviewResult==='returned'&&<p className="rounded bg-amber-50 p-3 text-sm">审核退回：{state.reviewNote}</p>}
  {step==='appointment'?<AppointmentStep key={ticketId} appointmentAt={state.appointmentAt} revision={doc.revision}
    busy={processing}
    lockedReason={state.receiptAt?'调试回单已提交，不能修改预约。':!editable?'当前仅可查看预约时间。':''}
    save={async command=>{const updated=await mutation.mutateAsync(command);return {revision:updated.revision,appointmentAt:updated.state.appointmentAt};}}
    read={async()=>{const latest=(await query.refetch({throwOnError:true})).data!;return {revision:latest.revision,appointmentAt:latest.state.appointmentAt};}}
    />:
  step==='checkin'&&requiresDebugging?<div className="space-y-3">
    <p className="font-medium">{active?.outAt ? `第 ${state.visits.length + 1} 次到访` : active ? `第 ${state.visits.length} 次到访` : '首次到访'}</p>
    {(() => {
      const departure = state.pendingDeparture?.point ?? (active?.outAt ? null : active?.departure ?? (active?.departedAt ? {
        at: active.departedAt,
        longitude: active.longitude,
        latitude: active.latitude,
        address: active.address,
      } : null));
      const arrivalPunch = active && !active.outAt ? {
        at: pointTime(active, 'arrival') ?? active.at,
        longitude: active.longitude,
        latitude: active.latitude,
        address: active.address,
      } : null;
      const canDepart = editable && !state.receiptAt && needsCheckin && !state.departedAt;
      const canArrive = editable && !state.receiptAt && needsCheckin && !!state.pendingDeparture;
      return <>
        <DebuggingPunchField
          label="出发打卡"
          recordedAt={departure?.at}
          address={departure?.address}
          longitude={departure?.longitude}
          latitude={departure?.latitude}
          disabled={processing || !editable || !!state.receiptAt || (!departure && !canDepart)}
          loading={punchingAction === 'depart'}
          onPunch={() => void punch('depart')}
          onCorrect={value => correctPunch('departure', state.pendingDeparture ? state.visits.length : state.visits.length - 1, departure!.at, value)}
        />
        <DebuggingPunchField
          label="到场打卡"
          recordedAt={arrivalPunch?.at}
          address={arrivalPunch?.address}
          longitude={arrivalPunch?.longitude}
          latitude={arrivalPunch?.latitude}
          disabled={processing || !editable || !!state.receiptAt || (!arrivalPunch && !canArrive)}
          loading={punchingAction === 'sign'}
          onPunch={() => void punch('sign')}
          onCorrect={value => correctPunch('arrival', state.visits.length - 1, arrivalPunch!.at, value)}
        />
        {editable&&needsCheckin&&!state.receiptAt&&!arrivalPunch&&!state.pendingDeparture&&<p className="text-sm text-muted-foreground">请先完成出发打卡，再进行到场打卡。</p>}
        {editable&&needsCheckin&&!state.receiptAt&&relocateControl}
      </>;
    })()}
    {locationError && (locationError.action==='depart'||locationError.action==='sign') && <p role="alert" className="text-sm text-destructive">{locationError.message}</p>}
    {active && !active.outAt ? <>
      <p role="status" className="text-emerald-700">已签到</p>
      {active.signFile && <TicketAttachment name={active.signFile.name} url={active.signFile.url}/> }
    </> : !editable ? <p>{active?.outAt ? '上次到访已暂存签退，当前仅可查看' : '尚未签到，当前仅可查看'}</p>
      : associationErrors.length > 0 && <div className="text-sm text-amber-700">{associationErrors.map(error=><p key={error}>{error}</p>)}</div>}
    {active?.outAt && <p className="text-sm text-muted-foreground">{active.makeups?.some(r=>r.point==='checkout')?'上次签退（人工补录）':active.closedBySave?'上次暂存':'上次暂存签退'}：{new Date(active.outAt).toLocaleString()}。{active.closedBySave?'再次到访需重新填写出发、到场、签退、回到驻点时间。':'再次到访需重新定位签到。'}</p>}
  </div>:step==='return'&&requiresDebugging?(
    <div className="space-y-4">
     <p className="font-medium">签退</p>
     <DebuggingPunchField
       label="签退打卡"
       recordedAt={checkoutAt}
       address={active?.checkout?.address}
       longitude={active?.checkout?.longitude}
       latitude={active?.checkout?.latitude}
       disabled={processing || !canPunchExit || active?.makeups?.some(entry=>entry.point==='checkout')}
       loading={punchingAction === 'checkout'}
       onPunch={() => void punch('checkout')}
       onCorrect={value => correctPunch('checkout', state.visits.length - 1, checkoutAt!, value)}
     />
     <DebuggingPunchField
       label="回到驻点打卡"
       recordedAt={returnedAt}
       address={active?.returned?.address}
       longitude={active?.returned?.longitude}
       latitude={active?.returned?.latitude}
       disabled={processing || !canPunchExit || !checkoutAt || active?.makeups?.some(entry=>entry.point==='returned')}
       loading={punchingAction === 'return'}
       onPunch={() => void punch('return')}
       onCorrect={value => correctPunch('returned', state.visits.length - 1, returnedAt!, value)}
     />
     {canPunchExit && !returnedAt && relocateControl}
     {canPunchExit && !checkoutAt && <p className="text-sm text-muted-foreground">签退后即可打卡回到驻点。</p>}
     {locationError?.action==='checkout'&&<p role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive"><span>{locationError.message}</span><Button variant="outline" disabled={processing} onClick={()=>void punch('checkout')}>{punchingAction==='checkout'?'正在处理…':'重新定位'}</Button></p>}
     {locationError?.action==='return'&&<p role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive"><span>{locationError.message}</span><Button variant="outline" disabled={processing} onClick={()=>void punch('return')}>{punchingAction==='return'?'正在处理…':'重新定位'}</Button></p>}
    </div>
   ):step==='service'?<>

   {task==='inspection'&&<div className="space-y-3">
    {field('equipmentConsistent')}
    {value('equipmentConsistent')==='不一致'&&field('inconsistentNote')}
    {constructionApplicable&&<>
     <section className="space-y-2 rounded-lg border p-3">
      <p className="text-sm">施工清单</p>
      {doc.inspectionContext?.checklistStatus==='available'
       ? doc.inspectionContext.files.map(file=><div key={file.filePath}><TicketAttachment name={file.name} url={file.url}/></div>)
       : <p className="text-sm text-muted-foreground">{doc.inspectionContext?.checklistStatus==='legacy'
        ? '历史工单未同步施工清单'
        : doc.inspectionContext?.checklistStatus==='missing'
         ? '工单未配置施工清单'
         : '施工清单读取失败，请刷新重试'}</p>}
      {(!doc.inspectionContext||doc.inspectionContext.checklistStatus==='unavailable')&&<Button variant="outline" disabled={processing||query.isFetching} onClick={()=>void query.refetch()}>{query.isFetching?'正在读取…':'重新读取清单'}</Button>}
     </section>
     {(editable||currentPhotos.length>0||!confirmations.length)&&<section className="space-y-2 rounded-lg border p-3">
      <div className="flex justify-between text-sm"><span>施工确认表</span><span>本次 {currentPhotos.length} 张</span></div>
      {editable&&<p className="text-xs text-muted-foreground">提交回单需新上传至少 1 张图片，可多选；暂存不限图片。历史图片仅可查看。</p>}
      <div className="ticket-attachment-grid compact-ticket-attachment-grid grid grid-cols-2 gap-2">{currentPhotos.map(file=><TicketAttachment key={file.filePath} {...file} removeDisabled={locked} onRemove={editable?()=>{
       setDraft(d=>({...d,files:{...d.files,constructionConfirmation:currentPhotos.filter(item=>item.filePath!==file.filePath)}}));markDirty();
      }:undefined}/>)}</div>
      {editable&&<Input type="file" aria-label="施工确认表" accept="image/*" multiple disabled={locked} onChange={e=>{
       const selected=Array.from(e.target.files??[]);e.target.value='';void addConfirmationPhotos(selected);
      }}/>}
     </section>}
     {field('constructionResult')}
     {['非我司施工不合格','我司施工不合格'].includes(value('constructionResult'))&&field('abnormalNote')}
    </>}
    {confirmations.length>0&&<section aria-label="历史施工确认表" className="space-y-3 rounded-lg border p-3">
     <h4 className="text-sm font-medium">历史施工确认表（仅查看）</h4>
     {confirmations.map(({at,files,kind})=><div key={files[0].filePath} className="space-y-2">
      <p className="text-xs text-muted-foreground">{new Date(at).toLocaleString()} · {kind} · {files.length} 张</p>
      <div className="ticket-attachment-grid compact-ticket-attachment-grid grid grid-cols-2 gap-2">{files.map(file=><TicketAttachment key={file.filePath} {...file}/>)}</div>
     </div>)}
    </section>}
   </div>}
   {task==='devices'&&<div className="space-y-3">
    <section className="space-y-3 rounded-lg border p-3" aria-label="项目设备">
     <div className="flex items-center justify-between gap-2"><strong>项目设备 {projectDevices.length} 台</strong><span className="text-xs text-muted-foreground">绑定到当前关联项目</span></div>
     <div className="flex gap-2"><Button variant="outline" disabled={locked||!doc.fields.projectId||deviceBusy} onClick={()=>{setDeviceSn('');setDeviceDialog('scan');}}>整机扫码</Button><Button variant="outline" disabled={locked||!doc.fields.projectId||deviceBusy} onClick={()=>{setDeviceSn('');setDeviceDialog('manual');}}>手动录入</Button></div>
     {!projectDevices.length?<p className="text-sm text-muted-foreground">尚未绑定项目设备</p>:<div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead><tr className="border-b"><th className="p-2">序号</th><th className="p-2">设备名称</th><th className="p-2">规格型号</th><th className="p-2">物料编码</th><th className="p-2">产品唯一编码</th><th className="p-2">所属项目</th><th className="p-2">操作</th></tr></thead><tbody>{projectDevices.map((item,index)=><tr key={item.id} className="border-b"><td className="p-2">{index+1}</td><td className="p-2">{item.name}</td><td className="p-2">{item.model||'—'}</td><td className="p-2">{item.partsBom||'—'}</td><td className="p-2">{item.sn}</td><td className="p-2">{item.projectName||'当前关联项目'}</td><td className="p-2"><Button variant="ghost" disabled={locked||deviceBusy} onClick={()=>void unbindProjectDevice(item.id)}>{deviceBusy?'处理中…':'解绑'}</Button></td></tr>)}</tbody></table></div>}
    </section>
    {!doc.fields.subsystems.length&&<p className="text-sm">可先上传调试检查清单并保存进度，关联子系统后补充各系统调试资料。</p>}
    {files('debugInspection','调试检查清单',1)}
    {doc.fields.subsystems.map(s=>{const description=debuggingSubsystemDescription(s.productType),photoRules=subsystemPhotoRules(s);
      const groups = deviceGroups(s).map(group => ({ ...group, complete: !photoRules.errors.length && !deviceGroupErrors(group, draft).length }));
      const photos = (group: typeof groups[number]) => group.photos.map(r => files(r.fileKey, r.name, r.required ? r.min : 0, r.max, r.requirement ?? r.description ?? ''));
      return <section key={s.id} className="space-y-3 rounded-lg border p-3"><strong>{subsystemIdentity(s)}</strong>{s.name&&s.name!==s.number&&<p className="text-xs text-muted-foreground">子系统名称　{s.name}</p>}<p className="text-sm">正式 parkcode：{s.parkcode||'未取得'} · {s.systemSoftware}</p><p className="text-xs text-muted-foreground">来源 parkcode（待核实）：{s.sourceParkcode||'未提供'}</p>{s.parkingSpaceCount != null && <p className="text-xs text-muted-foreground">车位数　{s.parkingSpaceCount}</p>}{subsystemChannelVisible(s.softwareSystem || s.productType) && s.channelCount != null && <p className="text-xs text-muted-foreground">通道数　{s.channelCount}</p>}{photoRules.errors.map(error=><p key={error} className="text-sm text-amber-700">资料缺失：{error}，请联系档案维护人员。</p>)}{field('subsystem:'+s.id,description.label,description.placeholder)}{groups[0].title ? <>
        <div className="flex items-center justify-between text-sm font-medium"><span>通道调试</span><span aria-live="polite">{groups.filter(g=>g.complete).length}/{groups.length} 通道已完成</span></div>
        {groups.map(group => <details key={group.valueKey} className="rounded-lg border">
          <summary className="cursor-pointer bg-muted/30 p-3 text-sm font-medium">{group.title}
            <span className={group.complete ? 'float-right text-emerald-700' : 'float-right text-muted-foreground'}>{group.complete ? '已完成' : '待完善'}</span>
          </summary>
          <div className="space-y-3 p-2">{field(group.valueKey, group.title + ' 调试说明', '请填写本通道调试情况')}{photos(group)}</div>
        </details>)}
      </> : photos(groups[0])}</section>;})}
   </div>}
   {task==='training'&&<div className="space-y-3">{field('trainingStart')}{field('trainingEnd')}<p className="text-sm">培训时长：{Date.parse(value('trainingEnd'))>Date.parse(value('trainingStart'))?((Date.parse(value('trainingEnd'))-Date.parse(value('trainingStart')))/60000)+' 分钟':'待填写时间'}</p>{files('training','客户签字培训记录',1,1)}</div>}
   {task==='acceptance'&&<div className="space-y-3">
    {state.customerAt ? <div className="space-y-1 text-sm">
     <p className="text-emerald-700">调试客户评价已提交</p>
     <p>提交时间：{new Date(state.customerAt).toLocaleString()}</p>
     {state.customerEvaluation?.resolved && <p>是否已解决：{state.customerEvaluation.resolved}</p>}
     {DEBUGGING_EVALUATION_RATINGS.map(([key,label])=>{const value=state.customerEvaluation?.[key];return value?<p key={key}>{label}：{value} 星</p>:null;})}
     {state.customerEvaluation?.comment && <p>评价说明：{state.customerEvaluation.comment}</p>}
     {state.customerEvaluation?.submitterPhone && <p>提交手机号：{state.customerEvaluation.submitterPhone}</p>}
    </div> : <>
     <p className="text-sm text-muted-foreground">客户可随时扫码填写评价信息并提交，无需等待调试回单。</p>
     {qr ? <CustomerEvaluationQr key={qr} src={qr} label="调试客户评价二维码"/> : <div className="space-y-2">
      <p className="text-sm text-muted-foreground">{mutation.isPending ? '二维码生成中…' : '客户评价二维码暂未取得。'}</p>
      {!readOnly&&!reviewAccess&&<Button variant="outline" disabled={mutation.isPending} onClick={()=>mutation.mutate({action:'qr',revision:revisionRef.current})}>{mutation.isPending?'生成中…':'生成客户评价二维码'}</Button>}
     </div>}
    </>}
   </div>}
  </>:managerReview}
  {editable&&(step==='return'||(step==='service'&&task==='acceptance'))&&<div className="space-y-2 border-t pt-4">
   {receiptErrors.length>0 && <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
    <p>请先完成以下调试节点后再提交回单：</p><ul className="list-disc pl-5">{receiptErrors.map(item=><li key={item.key}>{item.label}：{item.errors.join('、')}</li>)}</ul>
   </div>}
   <Button className="min-h-11 w-full" disabled={busy || mutation.isPending} onClick={submitReceipt}>{mutation.isPending && mutation.variables?.action==='receipt'?'正在提交…':'提交调试回单'}</Button>
  </div>}
  {checkoutError&&!checkoutOpen&&<p role="alert">{checkoutError}</p>}
  {(stale||mutation.isError)&&editable&&<Button variant="outline" disabled={reloading} onClick={async()=>{setReloading(true);try{const latest=await query.refetch();if(latest.data&&!latest.isError){editRevision.current=null;pendingSave.current=null;setDraft(latest.data.state.draft);setDirty(false);mutation.reset();}}finally{setReloading(false);}}}>{reloading?'正在重新载入…':'重新载入已保存资料'}</Button>}
  {editable && <ExecutionSaveBar
   ariaLabel="调试全局操作"
   message={locked ? (lockedReason || '当前记录仅可查看')
    : mutation.isPending ? (mutation.variables?.action === 'save' ? '正在保存…' : '正在处理，请稍候…')
    : mutation.isError && mutation.variables?.action === 'save' ? getErrorMessage(mutation.error, '操作失败，请重试')
    : autoSave && auto.status==='saving' ? '正在自动保存…'
    : autoSave && auto.status==='saved' ? `已自动保存 ${auto.savedAt}`
    : autoSave && auto.status==='error' ? `自动保存失败：${getErrorMessage(auto.error,'请点击暂存')}`
    : dirty ? (autoSave ? '资料有变更，正在自动保存' : '资料有变更，请点击暂存')
    : mutation.isSuccess && mutation.variables?.action === 'save' ? '已暂存，可次日继续填写；完成后仍需正式提交'
    : '暂存后可次日继续填写，完成后仍需正式提交'}
   tone={(mutation.isError && mutation.variables?.action === 'save') || (autoSave && auto.status === 'error') ? 'error'
    : (autoSave && auto.status === 'saved') || (mutation.isSuccess && mutation.variables?.action === 'save') ? 'success' : 'muted'}
   hint={!canSaveDraft ? '请先完成签退后再暂存。' : undefined}
   disabled={locked||!canSaveDraft}
   saving={mutation.isPending && mutation.variables?.action === 'save'}
   onSave={()=>void saveVisit()}
  />}
  <Dialog open={deviceDialog!==null} onOpenChange={open=>{if(!open&&!deviceBusy)setDeviceDialog(null);}}>
   <DialogContent>
    <DialogTitle>{deviceDialog==='scan'?'整机扫码':'手动录入设备'}</DialogTitle>
    <DialogDescription>{deviceDialog==='scan'?'扫描设备二维码后，将产品唯一编码填入下方确认绑定。':'填写设备产品唯一编码，系统会直接绑定到当前项目。'}</DialogDescription>
    {deviceDialog==='scan'&&<video ref={scanVideo} muted playsInline className="max-h-56 w-full rounded-lg bg-black" aria-label="设备二维码扫描预览"/>}
    <Input autoFocus value={deviceSn} placeholder="产品唯一编码 / 设备 SN" disabled={deviceBusy} onChange={e=>setDeviceSn(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')void bindProjectDevice();}} />
    <div className="flex gap-2"><Button variant="outline" className="flex-1" disabled={deviceBusy} onClick={()=>setDeviceDialog(null)}>取消</Button><Button className="flex-1" disabled={deviceBusy||!deviceSn.trim()} onClick={()=>void bindProjectDevice()}>{deviceBusy?'处理中…':'确认绑定'}</Button></div>
   </DialogContent>
  </Dialog>
  <Dialog open={checkoutOpen} onOpenChange={open=>{if(!processing)setCheckoutOpen(open);}}>
   <DialogContent showCloseButton={!processing} onInteractOutside={e=>{if(processing)e.preventDefault();}} onEscapeKeyDown={e=>{if(processing)e.preventDefault();}}>
    <DialogTitle>本次到访签退</DialogTitle>
    <DialogDescription>当前填写内容已暂存。上传签退照片后点击“签退”，结束本次到访；下次打开需重新定位签到。取消可继续填写。</DialogDescription>
    <label className="space-y-2 text-sm">签退照片
     <Input aria-label="签退照片" type="file" accept="image/*" capture="environment" disabled={processing} onChange={e=>{setCheckoutFile(e.target.files?.[0]??null);setCheckoutError('');}}/>
    </label>
    {editable&&relocateControl}
    {checkoutFile && <p className="text-sm">已选择：{checkoutFile.name}</p>}
    {checkoutError && <p role="alert" className="text-sm text-destructive">{checkoutError}</p>}
    <div className="flex gap-2">
     <Button variant="outline" className="min-h-11 flex-1" disabled={processing} onClick={()=>setCheckoutOpen(false)}>取消，继续填写</Button>
     <Button className="min-h-11 flex-1" disabled={processing||!checkoutFile} onClick={()=>void confirmCheckout()}>{processing?'正在签退…':'签退'}</Button>
    </div>
   </DialogContent>
  </Dialog>
  <DebuggingSaveHistory document={doc} />
  <DebuggingVisitHistory
    doc={doc}
    arrival={arrival}
    onSaved={(updated) => {
      cache.setQueryData(key, updated);
      void Promise.all([
        cache.invalidateQueries({ queryKey: ['ticket', ticketId] }),
        cache.invalidateQueries({ queryKey: ['m-ticket', ticketId] }),
        cache.invalidateQueries({ queryKey: ['m-delivery-list'] }),
        cache.invalidateQueries({ queryKey: ['m-tickets'] }),
        cache.invalidateQueries({ queryKey: ['my-work'] }),
      ]);
    }}
  />
  {beforeHistory}
 </section>;
}
