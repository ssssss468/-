import { subsystemIdentity } from '@shared/subsystem-display';
import { DebuggingVisitHistory } from './DebuggingVisitHistory';
import { DebuggingReadinessNotice } from './DebuggingReadinessNotice';
import { debuggingReadinessBlocked } from '@shared/delivery-source/debugging-readiness';
import { pointTime, visitIdAt, debuggingDraftPreparation } from '@shared/delivery-source/debugging-execution';
import { locateForCheckin } from '../../ticket-detail/amap-checkin';
import { SubmissionFeedback, type SubmissionIssue } from '../../ticket-detail/SubmissionFeedback';
import { useExecutionGuard, type ExecutionGuard } from '../../ticket-detail/useExecutionGuard';
import AppointmentStep from '../../ticket-detail/AppointmentStep';
import { NodeCompletionStatus } from '../../ticket-detail/NodeCompletionStatus';
import {debuggingSubmitErrors,debuggingNodeComplete} from '@shared/delivery-source/task-submit-validation';
import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import { deliveryStorageUrl } from '@shared/delivery-source/storage-url';
import { useEffect,useRef,useState } from 'react';
import { useQuery,useMutation,useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { resolveAppUrl } from '@lark-apaas/client-toolkit/utils/resolveAppUrl';
import { getDataloom } from '@lark-apaas/client-toolkit/dataloom';
import { getDefaultBucketId } from '@lark-apaas/client-toolkit/tools/storage';
import QRCode from 'qrcode';import { toast } from 'sonner';
import { DEBUGGING_STEPS,DEBUGGING_TASKS,DEBUGGING_VALUE_FIELDS,debuggingConstructionResults,debuggingSubsystemDescription,type DebuggingDocument,type DebuggingDraft,type DebuggingTask } from '@shared/delivery-source/debugging-execution';
import SubsystemAssociationPanel from '../../../components/SubsystemAssociationPanel';
import { subsystemPhotoRules } from '@shared/delivery-source/subsystem-association';
import { getTicketStatusLabel } from '@shared/delivery-source/api.interface';
import { Button } from '@client/src/delivery/legacy/components/ui/button';import { Input } from '@client/src/delivery/legacy/components/ui/input';
import { Textarea } from '@client/src/delivery/legacy/components/ui/textarea';import { Image } from '@client/src/delivery/legacy/components/ui/image';
import { TicketAttachment } from '../../ticket-detail/TicketAttachment';import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { ArrivalRecord } from '../../ticket-detail/ArrivalRecord';
import { CheckinAction } from '../../ticket-detail/CheckinAction';
import DebuggingOperatorInfo from './DebuggingOperatorInfo';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
const templateLabels:Record<string,string>={'0':'出入口','1':'车位引导','2':'路边停车','3':'人行门禁'};
export default function DebuggingExecutionPanel({ticketId,readOnly=false,reviewSceneId,reviewAccess=false,onGuardChange}:{onGuardChange?:(value:ExecutionGuard)=>void;ticketId:string;readOnly?:boolean;reviewSceneId?:string;reviewAccess?:boolean}){
 // reviewAccess：审核群成员经调试审核页进入，数据与审核均走群成员校验的 review 接口，不再使用管理人员接口。
 const endpoint=reviewAccess?'/api/delivery-migrated/debugging/tickets/'+ticketId+'/review-execution':reviewSceneId?'/api/delivery-migrated/review-scenes/'+reviewSceneId+'/task/debugging?role=trainer':null;
 const cache=useQueryClient(),key=['debugging-execution',ticketId,readOnly?'manager':'worker',reviewSceneId,reviewAccess];
 const query=useQuery({queryKey:key,queryFn:async()=>(await http.get<DebuggingDocument>(endpoint??('/api/delivery-migrated/debugging/'+(readOnly?'manager/':'')+'tickets/'+ticketId))).data,retry:false,refetchOnWindowFocus:'always',refetchOnMount:'always',refetchInterval:reviewAccess?false:query=>{const d=query.state.data;return d?.canEdit===false||(d&&debuggingReadinessBlocked(d))||(d?.state.receiptAt&&!d.state.customerAt)?10000:false;}});
 const [draft,setDraft]=useState<DebuggingDraft>({values:{},files:{}}),[dirty,setDirty]=useState(false),[step,setStep]=useState('service'),[task,setTask]=useState<DebuggingTask>('inspection'),[busy,setBusy]=useState(false),[qr,setQr]=useState(''),[note,setNote]=useState('');
 const [summary,setSummary]=useState('');
 const pendingSave=useRef<{key:string;requestId:string;revision:number}|null>(null);
 const editRevision=useRef<number|null>(null);
 const [locationError,setLocationError]=useState('');
 const checkoutRevision=useRef<number|null>(null);
 const [checkoutError,setCheckoutError]=useState('');
 const [checkoutOpen,setCheckoutOpen]=useState(false),[checkoutFile,setCheckoutFile]=useState<File|null>(null);
 const [associationGuard,setAssociationGuard]=useState<ExecutionGuard>();
 const [submitMissing,setSubmitMissing]=useState<SubmissionIssue[]>([]);
 const [operatorDirty,setOperatorDirty]=useState(false),[operatorSaving,setOperatorSaving]=useState(false);
 const stepNav=useRef<HTMLElement>(null);
 const associationDetails=useRef<HTMLDetailsElement>(null);
 const doc=query.data,state=doc?.state,active=state?.visits.at(-1);
 const returnedAt=active?pointTime(active,'returned'):null;
 const requiresDebugging=normalizeDebugMode(doc?.fields.debugMode)==='onsite';
 useEffect(()=>{
  const nav=stepNav.current,selected=nav?.querySelector<HTMLElement>('[aria-current="step"]');
  if(!nav||!selected)return;
  const navRect=nav.getBoundingClientRect(),selectedRect=selected.getBoundingClientRect();
  nav.scrollLeft+=selectedRect.left-navRect.left-(nav.clientWidth-selected.clientWidth)/2;
 },[step,task,doc?.fields.debugMode]);
 useEffect(()=>{if(doc&&!dirty)setDraft(doc.state.draft);},[doc,dirty]);
 useEffect(()=>{if(!doc)return;if(requiresDebugging&&state?.receiptAt&&state.customerAt&&state.visits.length&&!returnedAt)setStep('return');else if(state?.receiptAt){setStep('service');setTask('acceptance');}else if(!state?.appointmentAt)setStep('appointment');else if(requiresDebugging&&(!active||active.outAt))setStep('checkin');},[ticketId,requiresDebugging,state?.receiptAt,state?.customerAt,state?.visits.length,active?.outAt]);
 useEffect(()=>{let live=true;setQr('');if(state?.customerToken)void QRCode.toDataURL(resolveAppUrl('/delivery/m/debugging-acceptance/'+ticketId+'/'+state.customerToken),{width:220,margin:2}).then(v=>{if(live)setQr(v);}).catch(()=>toast.error('二维码生成失败'));return()=>{live=false;};},[state?.customerToken,ticketId]);
 const sending = useRef(false);
 const mutation=useMutation({onSettled:()=>{sending.current=false;},mutationFn:async(body:Record<string,unknown>)=>(await http.post<DebuggingDocument>(endpoint??('/api/delivery-migrated/debugging/'+(body.action==='review'?'manager/tickets/'+ticketId+'/review':'tickets/'+ticketId)),body.action==='review'?{revision:body.revision,approve:body.approve,note:body.note}:body)).data,onSuccess:async(d,body)=>{
  if(body.action==='appointment') await cache.cancelQueries({queryKey:key});
  if ('draft' in body) { editRevision.current=null;setDirty(false); setDraft(d.state.draft); }
  if(body.action==='save'){pendingSave.current=null;setSummary('');}
  if(body.action==='temporary'){setCheckoutOpen(false);setCheckoutFile(null);setStep('checkin');}
  cache.setQueryData(key,d);await Promise.all([cache.invalidateQueries({queryKey:['ticket',ticketId]}),cache.invalidateQueries({queryKey:['m-ticket',ticketId]}),cache.invalidateQueries({queryKey:['m-delivery-list']}),cache.invalidateQueries({queryKey:['m-tickets']}),cache.invalidateQueries({queryKey:['my-work']})]);if(body.action!=='appointment')toast.success(body.action==='save'?'进度已保存':body.action==='task'?'当前任务已完成':body.action==='receipt'?'回单已提交':body.action==='temporary'?'暂存签退成功':body.action==='sign'?'已签到':body.action==='depart'?'已出发打卡':body.action==='return'?'已回程打卡':'操作成功');},onError:(e,body)=>{if(body.action==='sign'||body.action==='correctArrival')void query.refetch();if(body.action!=='appointment')toast.error(getErrorMessage(e,'调试操作失败'));}});
 useExecutionGuard(!!summary || dirty || operatorDirty || associationGuard === 'unsaved', busy || mutation.isPending || operatorSaving || associationGuard === 'busy', onGuardChange);
 if(query.isLoading)return <p>正在读取调试资料…</p>;
 if(!doc||!state)return <div className="rounded-xl border p-4"><p>{getErrorMessage(query.error,'调试资料读取失败')}</p><Button onClick={()=>void query.refetch()}>重试</Button></div>;
 if(!requiresDebugging)return <section className="space-y-3 rounded-xl border bg-background p-4"><h3 className="font-semibold">调试执行情况</h3><p>{normalizeDebugMode(doc.fields.debugMode)==='none'?'本工单无需调试，调试任务已跳过。':'调试要求未确认，当前不可办理。'}</p></section>;
 const editable=!readOnly&&doc.canEdit&&!state.receiptAt&&['pending_debugging','pending_subsystem','pending_debug_approval','pending_accept','accepted','appointed','in_progress'].includes(doc.status);
 const readinessBlocked = debuggingReadinessBlocked(doc);
 const constructionApplicable = doc.inspectionContext?.checklistStatus !== 'not_applicable';
 const needsCheckin = requiresDebugging&&(!active||!!active.outAt);
 const needsAssociation = !doc.fields.values.subsystemIds.length;
 const associationErrors = doc.fields.values.subsystemIds.flatMap(id => {
   const subsystem = doc.fields.subsystems.find(item => item.id === id);
   return subsystem ? subsystemPhotoRules(subsystem).errors.map(error => subsystemIdentity(subsystem) + '：' + error) : ['关联的子系统档案不可用'];
 });
 const currentDeviceFileKeys=new Set(doc.fields.subsystems.flatMap(subsystem=>subsystemPhotoRules(subsystem).rules.map(rule=>'sub:'+subsystem.id+':'+rule.key)));
 const preservedTemplateFiles=Object.entries(draft.files).filter(([key])=>key.startsWith('sub:')&&!currentDeviceFileKeys.has(key)).flatMap(([,files])=>files);
 const processing = mutation.isPending || busy || operatorSaving || associationGuard !== undefined;
 const preparation = debuggingDraftPreparation(state);
 const executionLocked = !editable || needsCheckin || needsAssociation || readinessBlocked || processing || operatorDirty;
 const locked = !editable || processing || operatorDirty || (!preparation && (needsCheckin || needsAssociation || readinessBlocked));
 const markDirty=()=>{editRevision.current??=doc.revision;setDirty(true);};
 const stale=editRevision.current!==null&&editRevision.current!==doc.revision;
 const command=(body:Record<string,unknown>)=>{
  if(operatorDirty||operatorSaving){toast.error(operatorSaving?'请等待运营方/管理方保存完成。':'请先保存或取消运营方/管理方修改。');return;}
  if(associationGuard){toast.error('请先保存或取消未保存的子系统关联。');return;}
  if(!(preparation&&body.action==='save')&&readinessBlocked&&['depart','sign','save','task','receipt','temporary'].includes(String(body.action))){toast.error(doc.readiness?.reasons.join('；')||'请等待审批通过及正式ParkCode回填成功。');return;}
  if(!(preparation&&body.action==='save')&&needsAssociation&&['save','task','receipt','temporary'].includes(String(body.action))){toast.error('请先关联子系统并保存，再完成任务或提交调试回单。');return;}
  if(sending.current || mutation.isPending)return;
  sending.current=true;
  mutation.mutate({...body,revision:'draft' in body ? editRevision.current??doc.revision : doc.revision});
 };
 const receiptIssues = (): SubmissionIssue[] => {
  const issues: SubmissionIssue[] = [];
  if (readinessBlocked) issues.push({label:doc.readiness?.reasons.join('；')||'审批通过及正式ParkCode回填',go:()=>void query.refetch()});
  if (doc.fields.debugMode === 'onsite' && !state.appointmentAt) issues.push({label:'预约上门时间',go:()=>setStep('appointment')});
  if (needsCheckin) issues.push({label:'现场签到',go:()=>setStep('checkin')});
  if (needsAssociation || associationGuard === 'unsaved') issues.push({label:needsAssociation?'关联子系统并保存':'保存当前子系统关联',go:goToAssociation});
  issues.push(...associationErrors.map(label=>({label,go:goToAssociation})));
  for (const [id,label] of taskNames) {
   const missing = debuggingSubmitErrors(id,draft,doc.fields,doc.fields.source.acceptanceRequirement,doc.inspectionContext);
   for (const detail of missing) issues.push({label:label+'：'+detail,go:()=>goToTask(id)});
   if (!missing.length && !state.done.includes(id)) issues.push({label:'完成'+label,go:()=>goToTask(id)});
  }
  if (dirty) issues.push({label:'保存当前修改并完成对应任务',go:()=>goToTask(task==='acceptance'?'inspection':task)});
  return issues;
 };
 const submitReceipt = () => {
  if (!editable || mutation.isPending || busy || operatorSaving) return;
  const issues = receiptIssues();
  if (issues.length) { setSubmitMissing(issues); return; }
  command({action:'receipt'});
 };
 const completeTask = () => {
  if (executionLocked) return;
  const issues = debuggingSubmitErrors(task,draft,doc.fields,doc.fields.source.acceptanceRequirement,doc.inspectionContext);
  if (issues.length) { setSubmitMissing(issues.map(label=>({label,go:()=>goToTask(task)}))); return; }
  command({action:'task',task,draft});
 };
 const value=(name:string)=>draft.values[name]??'';
 const update=(name:string,v:string)=>{setDraft(d=>({...d,values:{...d.values,[name]:v}}));markDirty();};
 const field=(name:string,label?:string,placeholder?:string)=>{const rule=DEBUGGING_VALUE_FIELDS[name],title=label??rule?.label??name,options=name==='constructionResult'?debuggingConstructionResults(doc.inspectionContext):rule?.options;return <label key={name} className="block space-y-1 text-sm"><span>{title}</span>{!editable?<p className="whitespace-pre-wrap">{value(name)||'未填写'}</p>:options?<select className="w-full rounded border bg-background p-2" value={value(name)} disabled={locked} onChange={e=>update(name,e.target.value)}><option value="">请选择</option>{options.map(v=><option key={v}>{v}</option>)}</select>:rule?.type==='textarea'||name.startsWith('subsystem:')?<Textarea placeholder={placeholder??rule?.placeholder} value={value(name)} disabled={locked} onChange={e=>update(name,e.target.value)}/>:<Input type={rule?.type??'text'} placeholder={placeholder??rule?.placeholder} value={value(name)} disabled={locked} onChange={e=>update(name,e.target.value)}/>}</label>;};
 const upload=async(file:File)=>{const store=await getDataloom(),path='debugging/'+ticketId+'/'+crypto.randomUUID()+'-'+file.name.replace(/[^\p{L}\p{N}._-]/gu,'_'),result=await store.storage.from(getDefaultBucketId()).uploadFile(file,{filePath:path});if(result.error!==null)throw result.error;if(!result.data?.download_url)throw Error('上传未返回地址');return {name:file.name,url:deliveryStorageUrl(result.data.download_url,window.location.origin),filePath:result.data.file_path??path};};
 const files=(name:string,label:string,min=0,max=30,hint='')=><section key={name} className="space-y-2 rounded-lg border p-3"><div className="flex justify-between text-sm"><span>{label}</span><span>已上传 {draft.files[name]?.length??0} 份</span></div>{min>0&&<p className="text-xs text-muted-foreground">需上传 {min}–{max} 份</p>}{hint&&<p className="text-xs text-muted-foreground">{hint}</p>}{(draft.files[name]??[]).map((f,i)=><div className="flex min-w-0 flex-wrap items-center justify-between" key={f.filePath}><TicketAttachment name={f.name} url={f.url}/>{editable&&<Button variant="ghost" disabled={locked} onClick={()=>{setDraft(d=>({...d,files:{...d.files,[name]:d.files[name].filter((_,j)=>j!==i)}}));markDirty();}}>移除</Button>}</div>)}{editable&&<Input aria-label={label} type="file" multiple disabled={locked} onChange={async e=>{const selected=Array.from(e.target.files??[]);e.target.value='';if(!selected.length)return;if(selected.length+(draft.files[name]?.length??0)>max){toast.error('超出附件数量上限');return;}setBusy(true);try{const added=await Promise.all(selected.map(upload));setDraft(d=>({...d,files:{...d.files,[name]:[...(d.files[name]??[]),...added]}}));markDirty();}catch(err){toast.error(getErrorMessage(err,'上传失败'));}finally{setBusy(false);}}}/>}</section>;
 const saveVisit=async(checkout=false)=>{
  if(locked||sending.current)return;
  const lastSave=doc.saves?.at(-1);
  if(checkout&&!dirty&&!summary.trim()&&lastSave?.visitId===visitIdAt(state,state.visits.length-1)&&lastSave.requestRevision===doc.revision-1){
   checkoutRevision.current=doc.revision;setCheckoutError('');setCheckoutFile(null);setCheckoutOpen(true);return;
  }
  if(!summary.trim()){setCheckoutError('请填写本次完成情况');return;}
  const revision=editRevision.current??doc.revision;
  const key=JSON.stringify([ticketId,summary,draft,revision]);
  if(pendingSave.current?.key!==key)pendingSave.current={key,requestId:crypto.randomUUID(),revision};
  sending.current=true;setCheckoutError('');setCheckoutFile(null);
  try{
   const saved=await mutation.mutateAsync({action:'save',draft,summary,requestId:pendingSave.current.requestId,revision});
   if(checkout){checkoutRevision.current=saved.revision;setCheckoutOpen(true);}
  }catch{/* 保存失败由 mutation 展示错误，不打开签退页。 */}
 };
 const confirmCheckout=async()=>{
  if(!checkoutFile||processing||sending.current)return;
  sending.current=true;
  setCheckoutError('');setBusy(true);
  try{
   const {longitude,latitude}=await locateForCheckin();
   const uploaded=await upload(checkoutFile);
   await mutation.mutateAsync({action:'temporary',longitude,latitude,file:uploaded,revision:checkoutRevision.current});
  }catch(err){
   setCheckoutError(getErrorMessage(err,err instanceof Error?err.message:'签退失败，请重试。'));
   const latest=await query.refetch();
   if(latest.data && (latest.data.state.visits.at(-1)?.outAt||latest.data.revision!==checkoutRevision.current)){setCheckoutOpen(false);setCheckoutFile(null);setStep('checkin');}
  }
  finally{sending.current=false;setBusy(false);}
 };
 const punch=async(action:'depart'|'return')=>{
  if(processing||operatorDirty||sending.current||(action==='depart'&&readinessBlocked))return;
  setLocationError('');setBusy(true);sending.current=true;
  try{
   const {longitude,latitude}=await locateForCheckin();
   await mutation.mutateAsync({action,revision:doc.revision,longitude,latitude,...(action==='return'?{visitId:visitIdAt(state,state.visits.length-1)}:{})});
  }catch(error){setLocationError(getErrorMessage(error,error instanceof Error?error.message:'定位失败，请重试'));}
  finally{setBusy(false);sending.current=false;}
 };
 const taskNames=DEBUGGING_TASKS.filter(([id])=>id!=='acceptance');
 const unfinished = taskNames.filter(([id]) => !state.done.includes(id)
   || debuggingSubmitErrors(id, draft, doc.fields, doc.fields.source.acceptanceRequirement,doc.inspectionContext).length > 0);
 const currentLabel = taskNames.find(([id]) => id===task)?.[1];
 function goToTask(id: DebuggingTask){
   setStep('service');
   setTask(id);
 }
 const goToAssociation = () => {
   if (!associationDetails.current) return;
   associationDetails.current.open = true;
   associationDetails.current.scrollIntoView({ behavior:'smooth', block:'start' });
 };
 const arrival = (index: number) => {
   const visit = state.visits[index];
   const submittedCount = state.submittedVisitCount ?? (state.reviewResult ? state.visits.length : 0);
   if(visit.arrivalSource==='manual')return <p>人工补录到场 · {new Date(visit.at).toLocaleString()} · 无当时定位</p>;
   return <ArrivalRecord key={ticketId + visit.at} recordedAt={visit.at} visitIndex={index} revision={doc.revision}
     history={visit.arrivalHistory} address={visit.address} disabled={processing || operatorDirty}
     correct={editable && requiresDebugging && index >= submittedCount && !operatorDirty
       ? body => mutation.mutateAsync(body) : undefined} />;
 };
 const submitErrors=debuggingSubmitErrors(task,draft,doc.fields,doc.fields.source.acceptanceRequirement,doc.inspectionContext);
 const progressNodes:Array<{id:string;label:string;task?:DebuggingTask}>=[
  {id:'appointment',label:'预约上门'},
  ...DEBUGGING_STEPS.filter(([id])=>id==='checkin'&&requiresDebugging).map(([id,label])=>({id,label})),
  ...DEBUGGING_TASKS.filter(([id])=>id!=='acceptance').map(([id,label])=>({id,label,task:id})),
  ...DEBUGGING_TASKS.filter(([id])=>id==='acceptance').map(([id,label])=>({id,label,task:id})),
  ...(requiresDebugging?[{id:'return',label:'回程打卡'}]:[]),
 ];
 const receiptContent=(
  <div className="space-y-2">
   {!state.receiptAt && editable && <>
    {unfinished.map(([id,label])=>
     <Button key={id} variant="outline" className="w-full" disabled={processing}
      onClick={()=>goToTask(id)}>前往完成{label}</Button>
    )}
    {dirty && <p className="text-sm">请在任务步骤保存修改，再提交回单。</p>}
    {needsCheckin && <Button variant="outline" disabled={processing} onClick={()=>setStep('checkin')}>前往签到</Button>}
   </>}
  </div>);
 const managerReview=readOnly&&!reviewAccess&&doc.status==='pending_internal_acceptance'&&<div className="space-y-2"><Textarea aria-label="审核意见或退回原因" value={note} onChange={e=>setNote(e.target.value)}/><Button disabled={mutation.isPending} onClick={()=>command({action:'review',approve:true,note})}>审核通过</Button><Button variant="outline" disabled={mutation.isPending||!note.trim()} onClick={()=>command({action:'review',approve:false,note})}>退回整改</Button></div>;
 return <section className="min-w-0 space-y-4 rounded-xl border bg-background p-4 [overflow-wrap:anywhere]">
  <h3 className="font-semibold">调试执行情况</h3>
  {state.receiptAt ? <p className="text-sm text-emerald-700">调试回单已提交</p> :
    doc.currentNode==='construction' ? <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">当前为施工环节，调试待施工完成后办理。</p> :
    !editable && <p className="text-sm text-muted-foreground">{doc.assistHoursStaffId&&!readOnly?'请在历次执行记录中选择到访，登记本人工时。':'当前调试资料仅可查看。'}</p>}
  {(busy || mutation.isPending || associationGuard === 'busy') && <p role="status" className="text-sm">{mutation.isPending ? '正在保存操作结果…' : '正在处理，请稍候…'}</p>}
  {mutation.isError && <p role="alert" className="text-sm text-destructive">{getErrorMessage(mutation.error,'操作失败，请重试')}</p>}
  {doc.currentNode!=='construction'&&!state.receiptAt&&<p className="text-sm">节点状态：{getTicketStatusLabel(doc.status,'delivery','debugging')}</p>}
  {readinessBlocked && doc.currentNode !== 'construction' && !state.receiptAt &&
    <DebuggingReadinessNotice readiness={doc.readiness} busy={processing||query.isFetching} refresh={()=>void query.refetch()}/>}
  {needsAssociation && editable && <p role="status" className="text-sm text-amber-700">可先填写、上传并保存调试资料。关联子系统并满足准备条件后，可定位签到、完成任务及提交回单。</p>}
  {!!doc.templateChanges?.length && <section aria-label="设备调试模板变更" className="space-y-1 rounded-lg border border-amber-300 p-3 text-sm text-amber-900">
   <p>设备调试资料现按软件系统选择模板。以下子系统的要求已变化，原附件保留，请核对本页资料后重新提交设备调试。</p>
   {doc.templateChanges.map(change=><p key={change.subsystemId}>{change.name}：{change.previous.map(value=>templateLabels[value]??value).join('、')||'未确定'} → {change.current.map(value=>templateLabels[value]??value).join('、')||'待补档'}</p>)}
  </section>}
  {!!preservedTemplateFiles.length && <details className="space-y-2 rounded-lg border p-3">
   <summary className="text-sm font-medium">原模板保留附件（{preservedTemplateFiles.length}份）</summary>
   <p className="text-xs text-muted-foreground">这些附件已保留在原记录中，可继续查看。当前设备调试按软件系统对应的资料要求核对。</p>
   {preservedTemplateFiles.map(file=><div key={file.filePath} className="py-1"><TicketAttachment name={file.name} url={file.url}/></div>)}
  </details>}
  <Button variant="outline" className="min-h-11 w-full justify-between" disabled={processing}
    onClick={()=>goToTask('acceptance')}>
    <span>查看调试客户评价</span>
    <span>{state.customerAt?'已提交':state.receiptAt?'待客户扫码':'待提交回单'}</span>
  </Button>
  {dirty&&<p role="status" className="text-sm text-amber-700">当前修改尚未保存。</p>}
  <nav ref={stepNav} aria-label="服务进度，可左右滑动" className="work-steps debugging-steps grid grid-cols-4 gap-1 pb-1">
   {progressNodes.map((node,index)=>{
    const current=step==='service'?task:step;
    const selected=current===node.id;
    const completed=debuggingNodeComplete(doc,draft,node.id);
    return <Button key={node.id} variant="ghost" aria-current={selected?'step':undefined}
     disabled={processing} className="flex h-auto min-h-24 min-w-0 flex-col gap-1 whitespace-normal px-1 py-2 text-xs"
     onClick={()=>{if(node.task)goToTask(node.task);else setStep(node.id);}}>
     <span className={'step-index flex size-7 items-center justify-center rounded-full text-sm '+(selected?'bg-primary text-primary-foreground':completed?'bg-emerald-100 text-emerald-700':'bg-muted text-muted-foreground')}>{completed?'✓':index+1}</span>
     <span className={'node-label ' + (selected?'text-primary':'text-muted-foreground')}>{node.label}</span>
     <NodeCompletionStatus complete={completed} />
    </Button>;
   })}
  </nav>
  <details ref={associationDetails} className="subsystem-details rounded-lg border px-3">
   <summary className="flex items-center justify-between gap-2 text-sm font-medium">关联子系统 <span className="text-muted-foreground">已关联 {doc.fields.subsystems.length} 项</span></summary>
   <SubsystemAssociationPanel ticketId={ticketId} readOnly={readOnly || !doc.canEdit || !!reviewSceneId || reviewAccess}
     readOnlyItems={readOnly || !doc.canEdit || !!reviewSceneId || reviewAccess ? doc.fields.subsystems : undefined}
     disabled={busy || mutation.isPending || operatorSaving || operatorDirty || associationGuard !== undefined} onGuardChange={setAssociationGuard}/>
  </details>
  <DebuggingOperatorInfo
   ticketId={ticketId}
   document={doc}
   canEdit={editable && !readOnly && !reviewSceneId && !reviewAccess}
   disabled={busy || mutation.isPending || associationGuard !== undefined}
   onSaved={updated=>cache.setQueryData(key,updated)}
   onDirtyChange={setOperatorDirty}
   onSavingChange={setOperatorSaving}
   reload={async()=>{try{return (await query.refetch({throwOnError:true})).data??null;}catch{return null;}}}
  />
  {associationGuard === 'unsaved' && <p role="status" className="text-sm text-amber-700">请先保存或取消未保存的子系统关联，再继续其他调试操作。</p>}
  {state.reviewResult==='returned'&&<p className="rounded bg-amber-50 p-3 text-sm">审核退回：{state.reviewNote}</p>}
  {step==='appointment'?<AppointmentStep key={ticketId} appointmentAt={state.appointmentAt} revision={doc.revision}
    busy={processing || operatorDirty}
    lockedReason={state.receiptAt?'调试回单已提交，不能修改预约。':doc.currentNode==='construction'?'待施工完成并进入调试环节后可预约。':!editable?'当前仅可查看预约时间。':''}
    save={async command=>{const updated=await mutation.mutateAsync(command);return {revision:updated.revision,appointmentAt:updated.state.appointmentAt};}}
    read={async()=>{const latest=(await query.refetch({throwOnError:true})).data!;return {revision:latest.revision,appointmentAt:latest.state.appointmentAt};}}
    />:
  step==='checkin'&&requiresDebugging?<div className="space-y-3">
    <p className="font-medium">{active?.outAt ? `第 ${state.visits.length + 1} 次到访` : active ? `第 ${state.visits.length} 次到访` : '首次到访'}</p>
    {editable&&!readinessBlocked&&needsCheckin&&state.appointmentAt&&!needsAssociation&&!associationErrors.length&&!state.departedAt&&<Button disabled={processing||operatorDirty} onClick={()=>void punch('depart')}>出发打卡</Button>}
    {active && !active.outAt ? <>
      <p role="status" className="text-emerald-700">已签到</p>
      {arrival(state.visits.length - 1)}
      {active.signFile && <TicketAttachment name={active.signFile.name} url={active.signFile.url}/> }
      {editable && <Button className="w-full" variant="outline" disabled={processing} onClick={()=>goToTask('inspection')}>继续现场核查</Button>}
    </> : !editable ? <p>{active?.outAt ? '上次到访已暂存签退，当前仅可查看' : '尚未签到，当前仅可查看'}</p>
      : !state.appointmentAt ? <Button className="w-full" disabled={processing} onClick={() => setStep('appointment')}>去预约</Button>
      : needsAssociation ? <div className="space-y-2"><p role="status" className="text-sm text-amber-700">请先关联本工单的正式子系统并保存，之后即可定位签到。</p><Button className="w-full" disabled={processing} onClick={goToAssociation}>去关联子系统</Button></div>
      : readinessBlocked ? <p className="text-sm text-amber-800">审批及正式ParkCode尚未就绪，暂不能出发或签到。</p>
      : associationErrors.length ? <div className="space-y-2"><p role="alert" className="text-sm text-amber-700">关联子系统资料缺失，请联系档案维护人员补齐后刷新。</p>{associationErrors.map(error=><p key={error} className="text-sm text-amber-700">{error}</p>)}<Button className="w-full" variant="outline" disabled={processing} onClick={goToAssociation}>查看关联子系统</Button></div>
      : <CheckinAction key={ticketId} photo={false} busy={processing||operatorDirty} submit={async getPoint => {
          const { longitude, latitude } = getPoint();
          await mutation.mutateAsync({ action:'sign', revision:doc.revision, longitude, latitude });
        }} />}
    {state.departedAt && <p className="text-sm text-muted-foreground">出发打卡：{new Date(state.departedAt).toLocaleString()}</p>}
    {active?.outAt && <p className="text-sm text-muted-foreground">{active.makeups?.some(r=>r.point==='checkout')?'上次签退（人工补录）':'上次暂存签退'}：{new Date(active.outAt).toLocaleString()}。再次到访需重新定位签到。</p>}
  </div>:step==='return'&&requiresDebugging?(
    <div className="space-y-3">
     <p className="font-medium">回程打卡（回到驻点）</p>
    {returnedAt&&!state.pendingDeparture?<p>已回到驻点：{new Date(returnedAt).toLocaleString()}</p>:!readOnly&&doc.canEdit&&active&&!state.pendingDeparture&&doc.status!=='cancelled'&&(active.outAt||state.receiptAt&&!active.id)?<Button disabled={processing||operatorDirty} onClick={()=>void punch('return')}>回程打卡</Button>:<p>本次签退后可登记回到驻点。</p>}
    {!readOnly&&doc.canEdit&&doc.status!=='cancelled'&&state.receiptAt&&active?.id&&!active.outAt&&<Button disabled={processing||operatorDirty} onClick={()=>{checkoutRevision.current=doc.revision;setCheckoutError('');setCheckoutOpen(true);}}>本次到访签退</Button>}
    </div>
   ):step==='service'?<>

   {task==='inspection'&&<div className="space-y-3">
    {field('equipmentConsistent')}
    {value('equipmentConsistent')==='不一致'&&field('inconsistentNote')}
    {constructionApplicable&&<>
     <section className="space-y-2 rounded-lg border p-3">
      <p className="text-sm">施工检查清单</p>
      {doc.inspectionContext?.checklistStatus==='available'
       ? doc.inspectionContext.files.map(file=><div key={file.filePath}><TicketAttachment name={file.name} url={file.url}/></div>)
       : <p className="text-sm text-muted-foreground">{doc.inspectionContext?.checklistStatus==='legacy'
        ? '历史工单未同步施工检查清单'
        : doc.inspectionContext?.checklistStatus==='missing'
         ? '请先由施工服务商在施工节点上传施工检查清单'
         : '施工检查清单读取失败，请刷新重试'}</p>}
      {(!doc.inspectionContext||doc.inspectionContext.checklistStatus==='unavailable')&&<Button variant="outline" disabled={processing} onClick={()=>void query.refetch()}>重新读取清单</Button>}
     </section>
     {field('constructionResult')}
     {['非我司施工不合格','我司施工不合格'].includes(value('constructionResult'))&&field('abnormalNote')}
    </>}
   </div>}
   {task==='devices'&&<div className="space-y-3"><p className="text-sm">关联子系统：关联几个就调试几个</p>{!doc.fields.subsystems.length&&<p className="text-sm">可先上传调试检查清单并保存进度，关联子系统后补充各系统调试资料。</p>}<p className="text-xs text-muted-foreground">设备查询、扫码绑定和业务系统通道同步接口尚未接通。</p>{files('debugInspection','调试检查清单',1)}{doc.fields.subsystems.map(s=>{const description=debuggingSubsystemDescription(s.productType),photoRules=subsystemPhotoRules(s);return <section key={s.id} className="space-y-3 rounded-lg border p-3"><strong>{subsystemIdentity(s)}</strong>{s.name&&s.name!==s.number&&<p className="text-xs text-muted-foreground">历史记录名称　{s.name}</p>}<p className="text-sm">正式 parkcode：{s.parkcode||'未取得'} · {s.systemSoftware}</p><p className="text-xs text-muted-foreground">来源 parkcode（待核实）：{s.sourceParkcode||'未提供'}</p>{photoRules.errors.map(error=><p key={error} className="text-sm text-amber-700">资料缺失：{error}，请联系档案维护人员。</p>)}{field('subsystem:'+s.id,description.label,description.placeholder)}{photoRules.rules.map(r=>files('sub:'+s.id+':'+r.key,r.name,r.required?r.min:0,r.max,r.requirement??r.description??''))}</section>;})}</div>}
   {task==='training'&&<div className="space-y-3">{field('trainingStart')}{field('trainingEnd')}<p className="text-sm">培训时长：{Date.parse(value('trainingEnd'))>Date.parse(value('trainingStart'))?((Date.parse(value('trainingEnd'))-Date.parse(value('trainingStart')))/60000)+' 分钟':'待填写时间'}</p>{files('training','客户签字培训记录',1,1)}</div>}
   {task==='acceptance'&&<div className="space-y-3">{state.receiptAt&&!state.customerAt&&<p className="text-sm">回单已提交，请出示二维码并等待客户扫码评价。</p>}{state.customerAt?null:qr?<div className="space-y-2"><Image src={qr} width={220} alt="客户评价二维码"/><p className="text-xs text-muted-foreground">客户填写入口目前要求飞书平台登录与应用访问权限。</p></div>:<p className="text-sm text-muted-foreground">{state.receiptAt?'正在准备客户评价二维码，若长时间未显示，请刷新页面。':'完成现场核查、设备调试、客户培训并提交回单后，生成客户评价二维码。'}</p>}<p className="text-sm">客户评价：{state.customerAt?'已提交':'尚未提交'}</p>{receiptContent}{state.receiptAt&&requiresDebugging&&state.visits.length>0&&doc.canEdit&&!readOnly&&!returnedAt&&doc.status!=='cancelled'&&<Button variant="outline" disabled={processing} onClick={()=>setStep('return')}>前往回程打卡</Button>}</div>}
   {editable && task!=='acceptance' && (
    <footer className="space-y-3 border-t pt-4">
     {needsCheckin&&!preparation ? <Button className="w-full" variant="outline" disabled={processing} onClick={()=>setStep('checkin')}>前往签到后填写资料</Button> : <>
      <p role="status" className="text-sm text-muted-foreground">
       {dirty ? '修改尚未保存' : state.done.includes(task) ? currentLabel+'已完成' :
         mutation.isSuccess && mutation.variables?.action==='save' ? '进度已保存' : '保存进度后可稍后继续填写'}
      </p>
      {submitErrors.length>0 && <p className="text-sm">待补资料：{submitErrors.join('、')}</p>}
      <div className="flex flex-wrap gap-2">
       <Button className="min-h-11 flex-1" variant="outline" disabled={locked} onClick={()=>void saveVisit()}>保存进度</Button>
       {state.done.includes(task) && !dirty && !submitErrors.length
         ? <Button className="min-h-11 flex-1" disabled={locked} onClick={()=>goToTask(unfinished[0]?.[0]??'acceptance')}>{unfinished.length?'继续下一项':'前往回单'}</Button>
         : <Button className="min-h-11 flex-1" disabled={executionLocked} onClick={completeTask}>完成{currentLabel}</Button>}
      </div>
     </>}
    </footer>
   )}
  </>:managerReview}
  <DebuggingVisitHistory doc={doc} arrival={arrival} onSaved={!readOnly&&!reviewSceneId&&!reviewAccess?updated=>cache.setQueryData(key,updated):undefined}/>
  {locationError&&<p role="alert">{locationError}</p>}
  {editable&&(!needsCheckin||preparation)&&<label className="block text-sm">本次完成情况<Textarea value={summary} maxLength={4000} disabled={processing||operatorDirty} onChange={e=>{editRevision.current??=doc.revision;setSummary(e.target.value);setCheckoutError('');}}/></label>}
  {checkoutError&&!checkoutOpen&&<p role="alert">{checkoutError}</p>}
  {(stale||mutation.isError)&&editable&&<Button variant="outline" onClick={async()=>{const latest=await query.refetch();if(latest.data&&!latest.isError){editRevision.current=null;pendingSave.current=null;setDraft(latest.data.state.draft);setDirty(false);mutation.reset();}}}>重新载入已保存资料</Button>}
  {editable && <footer aria-label="调试全局操作" className="sticky bottom-0 z-10 space-y-2 border-t bg-background py-3">
   <Button className="min-h-11 w-full" disabled={busy || mutation.isPending || associationGuard === 'busy'} onClick={submitReceipt}>{mutation.isPending && mutation.variables?.action==='receipt'?'正在提交…':'提交调试回单'}</Button>
   {requiresDebugging && !needsCheckin && <Button className="min-h-11 w-full" variant="outline" disabled={locked} onClick={()=>void saveVisit(true)}>暂存签退</Button>}
  </footer>}
  <SubmissionFeedback title="调试任务" issues={submitMissing} close={()=>setSubmitMissing([])} />
  <Dialog open={checkoutOpen} onOpenChange={open=>{if(!processing)setCheckoutOpen(open);}}>
   <DialogContent showCloseButton={!processing} onInteractOutside={e=>{if(processing)e.preventDefault();}} onEscapeKeyDown={e=>{if(processing)e.preventDefault();}}>
    <DialogTitle>本次到访签退</DialogTitle>
    <DialogDescription>当前填写内容已暂存。上传签退照片后点击“签退”，结束本次到访；下次打开需重新定位签到。取消可继续填写。</DialogDescription>
    <label className="space-y-2 text-sm">签退照片
     <Input aria-label="签退照片" type="file" accept="image/*" capture="environment" disabled={processing} onChange={e=>{setCheckoutFile(e.target.files?.[0]??null);setCheckoutError('');}}/>
    </label>
    {checkoutFile && <p className="text-sm">已选择：{checkoutFile.name}</p>}
    {checkoutError && <p role="alert" className="text-sm text-destructive">{checkoutError}</p>}
    <div className="flex gap-2">
     <Button variant="outline" className="min-h-11 flex-1" disabled={processing} onClick={()=>setCheckoutOpen(false)}>取消，继续填写</Button>
     <Button className="min-h-11 flex-1" disabled={processing||!checkoutFile} onClick={()=>void confirmCheckout()}>{processing?'正在签退…':'签退'}</Button>
    </div>
   </DialogContent>
  </Dialog>
 </section>;
}
