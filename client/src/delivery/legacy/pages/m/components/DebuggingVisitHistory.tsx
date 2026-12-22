import { VisitRegistration } from './VisitRegistration';
import { visitIdAt, type DebuggingDocument, type TravelPunch } from '@shared/delivery-source/debugging-execution';
import { TicketAttachment } from '../../ticket-detail/TicketAttachment';
import type { ReactNode } from 'react';

export function DebuggingVisitHistory({doc,arrival,onSaved}:{onSaved?:(doc:DebuggingDocument)=>void;doc:DebuggingDocument;arrival:(index:number)=>ReactNode}) {
 const {state,saves=[]}=doc;
 const stamp=(at:string)=>new Date(at).toLocaleString();

 if(!state.visits.length&&!state.pendingDeparture&&!state.returnPunch)return null;

 const point=(label:string,punch?:TravelPunch,legacyTime?:string|null)=><p>{label}：{punch ? `${stamp(punch.at)} · 定位 ${punch.longitude}，${punch.latitude} ${punch.address??''}` : legacyTime ? `${stamp(legacyTime)} · 位置未记录` : '未记录'}</p>;
 return <details className="rounded-lg border p-3"><summary>到访记录（{state.visits.length+(state.pendingDeparture?1:0)}）</summary>
  {state.visits.map((visit,index)=>{
   const id=visitIdAt(state,index),records=saves.filter(save=>save.visitId===id);
   return <details key={id} className="space-y-2 border-b py-3 text-sm"><summary>第 {index+1} 次到访 · {records.length} 次暂存</summary>
    {!visit.makeups?.some(r=>r.point==='departure')&&point('出发',visit.departure,visit.departedAt)}{arrival(index)}{visit.arrivalSource!=='manual'&&<p>到场定位：{visit.longitude}，{visit.latitude}</p>}
    {visit.signFile&&<TicketAttachment {...visit.signFile}/>}{!visit.makeups?.some(r=>r.point==='checkout')&&point('签退',visit.checkout,visit.closedBySave?null:visit.outAt)}
    {visit.outFile&&<TicketAttachment {...visit.outFile}/>}{!visit.makeups?.some(r=>r.point==='returned')&&point('回到驻点',visit.returned)}
    <VisitRegistration doc={doc} index={index} visitId={id} onSaved={onSaved}/>
    {!records.length&&<p>本次完成情况：未记录</p>}
   </details>;
  })}
  {state.pendingDeparture&&<div>第 {state.visits.length+1} 次到访{point('出发',state.pendingDeparture.point)}<VisitRegistration doc={doc} visitId={state.pendingDeparture.visitId} index={state.visits.length} onSaved={onSaved}/></div>}
  {state.returnPunch&&!state.visits.some(visit=>visit.returned?.at===state.returnPunch?.at)&&point('历史回程（到访归属未确定）',state.returnPunch)}
 </details>;
}
