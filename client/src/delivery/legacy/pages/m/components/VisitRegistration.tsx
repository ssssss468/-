import { useRef, useState } from 'react';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { lockedVisits, pointTime, visitPoints, type DebuggingDocument, type VisitPoint } from '@shared/delivery-source/debugging-execution';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { Textarea } from '@client/src/components/ui/textarea';
import { Dialog } from '@/components/ui/dialog';
import { DateTimePickerDialog } from '@client/src/delivery/legacy/components/DateTimePickerDialog';
import { getErrorMessage } from '../../../utils/api-error';

type Props = {doc:DebuggingDocument; index:number; visitId:string; onSaved?:(doc:DebuggingDocument)=>void};
const stamp=(s:string)=>new Date(s).toLocaleString();
export function VisitRegistration({doc,index,visitId,onSaved}:Props){
 const visit=doc.state.visits[index], pending=doc.state.pendingDeparture;
 const open=onSaved && index>=lockedVisits(doc.state) && doc.currentNode==='debugging' && !doc.state.receiptAt && ['pending_debugging','pending_subsystem','pending_debug_approval','pending_accept','accepted','appointed','in_progress'].includes(doc.status);
 const points=(Object.keys(visitPoints) as VisitPoint[]).filter(p=>visit ? !pointTime(visit,p)||visit.makeups?.some(r=>r.point===p) : p==='arrival');
 const canMakeup=open && doc.makeupStaffId && doc.makeupStaffId===(visit?.staffId??pending?.point.staffId) && points.length>0;
 const canHours=open && visit && doc.assistHoursStaffId;
 const hours=doc.assistHours?.filter(r=>r.visitId===visitId)??[];
 const [conflict,setConflict]=useState(false);
 const [mode,setMode]=useState<'makeup'|'assist-hours'>(),[point,setPoint]=useState<VisitPoint>('arrival');
 const [value,setValue]=useState(''),[note,setNote]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[pickerOpen,setPickerOpen]=useState(false);
 const attempt=useRef({revision:0,requestId:''}),sending=useRef(false);
 const begin=(kind:'makeup'|'assist-hours')=>{
  const own=hours.filter(r=>r.staffId===doc.assistHoursStaffId).at(-1);
  setConflict(false);setMode(kind);setPoint(points[0]);setValue(kind==='assist-hours'&&own?String(own.hours):'');setNote(kind==='assist-hours'?own?.note??'':'');setError('');
  attempt.current={revision:doc.revision,requestId:crypto.randomUUID()};
 };
 const save=async()=>{
  if(sending.current||!onSaved||!mode)return;
  const date=new Date(value),quantity=Number(value);
  if(!note.trim()||(mode==='makeup'?!Number.isFinite(date.getTime()):!(Number.isFinite(quantity)&&quantity>0))){setError(mode==='makeup'?'请填写有效的补卡时间和原因':'请填写正数工时和说明');return;}
  sending.current=true;setBusy(true);setError('');
  try{
   const body=mode==='makeup'?{point,actualAt:date.toISOString(),reason:note.trim()}:{hours:quantity,note:note.trim()};
   const result=await http.post<DebuggingDocument>('/api/delivery-migrated/debugging/tickets/'+doc.ticketId+'/'+mode,{...attempt.current,visitId,...body});
   onSaved(result.data);setMode(undefined);
  }catch(e){setConflict((e as {response?:{status?:number}})?.response?.status===409);setError(getErrorMessage(e,'登记失败，请重试'));}finally{sending.current=false;setBusy(false);}
 };
 return <section className="space-y-2">
  {visit?.makeups?.map(r=><p key={r.requestId}>人工补卡 · {visitPoints[r.point]} {stamp(r.actualAt)} · 原始时间 {r.originalAt?stamp(r.originalAt):'未记录'}{r.previousAt&&` · 上次补填 ${stamp(r.previousAt)}`} · 原因 {r.reason} · {r.name} · 登记时间 {stamp(r.registeredAt)} · 无当时定位</p>)}
  {hours.map((r,i)=><p key={r.requestId}>{hours.slice(i+1).some(later=>later.staffId===r.staffId)?'工时更正前':'当前协助工时'} · {r.name} · {r.hours} 小时 · {r.note} · {stamp(r.registeredAt)}</p>)}
  {!mode&&canMakeup&&<Button variant="outline" onClick={()=>begin('makeup')}>补录漏卡</Button>}
  {!mode&&canHours&&<Button variant="outline" onClick={()=>begin('assist-hours')}>登记本人工时</Button>}
  {mode&&(mode==='makeup'?canMakeup:canHours)&&<fieldset disabled={busy} className="space-y-2">
   {mode==='makeup'&&<label>漏卡节点<select value={point} onChange={e=>setPoint(e.target.value as VisitPoint)}>{points.map(p=><option key={p} value={p}>{visitPoints[p]}</option>)}</select></label>}
   <label>{mode==='makeup'?'补卡实际时间':'本次工时（小时）'}{mode==='makeup'
    ? <Button type="button" variant="outline" className="w-full justify-between" disabled={busy}
        onClick={()=>setPickerOpen(true)}>
        <span>{value?value.replace('T',' '):'选择日期和时间'}</span><span>选择</span>
      </Button>
    : <Input type="number" step="any" value={value} onChange={e=>setValue(e.target.value)}/>}</label>
   <label>{mode==='makeup'?'补卡原因':'工时说明'}<Textarea value={note} maxLength={1000} onChange={e=>setNote(e.target.value)}/></label>
   {error&&<p role="alert">{error}</p>}{conflict&&<Button variant="outline" onClick={async()=>{
    setBusy(true);
    try{
     const latest=await http.get<DebuggingDocument>('/api/delivery-migrated/debugging/tickets/'+doc.ticketId);
     onSaved?.(latest.data);attempt.current={revision:latest.data.revision,requestId:crypto.randomUUID()};setConflict(false);setError('已读取最新记录，请核对后保存');
    }catch(e){setError(getErrorMessage(e,'读取失败，请重试'));}finally{setBusy(false);}
   }} disabled={busy}>{busy?'正在读取…':'读取最新记录'}</Button>}<Button disabled={conflict||busy} onClick={()=>void save()}>{busy?'保存中…':'保存登记'}</Button> <Button variant="outline" disabled={busy} onClick={()=>{setMode(undefined);setPickerOpen(false);}}>取消登记</Button>
  </fieldset>}
  {mode==='makeup'&&pickerOpen&&<Dialog open onOpenChange={open=>{if(!busy)setPickerOpen(open);}}>
    <DateTimePickerDialog
      title="选择补卡实际时间"
      description="选择漏卡节点对应的实际日期和时间。"
      initialValue={value}
      busy={busy}
      onCancel={()=>{if(!busy)setPickerOpen(false);}}
      onConfirm={selected=>{setValue(selected);setPickerOpen(false);}}
    />
  </Dialog>}
 </section>;
}
