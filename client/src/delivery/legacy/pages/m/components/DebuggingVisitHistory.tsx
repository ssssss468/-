import { VisitRegistration } from './VisitRegistration';
import { DEBUGGING_TASKS, DEBUGGING_VALUE_FIELDS, visitIdAt, type DebuggingDocument, type TravelPunch, type VisitSave } from '@shared/delivery-source/debugging-execution';
import { TicketAttachment } from '../../ticket-detail/TicketAttachment';
import type { ReactNode } from 'react';

export function DebuggingVisitHistory({doc,arrival,onSaved}:{onSaved?:(doc:DebuggingDocument)=>void;doc:DebuggingDocument;arrival:(index:number)=>ReactNode}) {
 const {state,saves=[]}=doc;
 const stamp=(at:string)=>new Date(at).toLocaleString();
 const saveRecord=(save:VisitSave)=><details key={save.id} className="rounded border p-2"><summary>{stamp(save.at)} · {save.savedBy} · {save.summary||'完成情况未记录'}</summary>
  <p className="whitespace-pre-wrap">本次完成情况：{save.summary||'未记录'}</p>
  <p>当时已完成任务：{DEBUGGING_TASKS.filter(([task])=>save.done.includes(task)).map(([,name])=>name).join('、')||'无'}</p>
  {Object.entries(save.draft.values).map(([key,value])=><p key={key}>{DEBUGGING_VALUE_FIELDS[key]?.label??key}：{value||'未填写'}</p>)}
  {Object.entries(save.draft.files).flatMap(([category,files])=>files.map(file=><div key={category+file.filePath}>{category==='constructionConfirmation'&&<span>施工确认表</span>}<TicketAttachment {...file}/></div>))}
 </details>;
 const preparations=saves.filter(save=>save.visitId==='preparation');
 const point=(label:string,punch?:TravelPunch,legacyTime?:string|null)=><p>{label}：{punch ? `${stamp(punch.at)} · 定位 ${punch.longitude}，${punch.latitude} ${punch.address??''}` : legacyTime ? `${stamp(legacyTime)} · 位置未记录` : '未记录'}</p>;
 return <details className="rounded-lg border p-3"><summary>历次执行记录（{state.visits.length+(state.pendingDeparture?1:0)}）</summary>
  {preparations.length>0&&<details className="space-y-2 border-b py-3 text-sm"><summary>到访前准备 · {preparations.length} 次暂存</summary>{preparations.map(saveRecord)}</details>}
  {state.visits.map((visit,index)=>{
   const id=visitIdAt(state,index),records=saves.filter(save=>save.visitId===id);
   return <details key={id} className="space-y-2 border-b py-3 text-sm"><summary>第 {index+1} 次到访 · {records.length} 次暂存</summary>
    {!visit.makeups?.some(r=>r.point==='departure')&&point('出发',visit.departure,visit.departedAt)}{arrival(index)}{visit.arrivalSource!=='manual'&&<p>到场定位：{visit.longitude}，{visit.latitude}</p>}
    {visit.signFile&&<TicketAttachment {...visit.signFile}/>}{!visit.makeups?.some(r=>r.point==='checkout')&&point('签退',visit.checkout,visit.outAt)}
    {visit.outFile&&<TicketAttachment {...visit.outFile}/>}{!visit.makeups?.some(r=>r.point==='returned')&&point('回到驻点',visit.returned)}
    <VisitRegistration doc={doc} index={index} visitId={id} onSaved={onSaved}/>
    {!records.length&&<p>本次完成情况：未记录</p>}
    {records.map(saveRecord)}
   </details>;
  })}
  {state.pendingDeparture&&<div>第 {state.visits.length+1} 次到访{point('出发',state.pendingDeparture.point)}<VisitRegistration doc={doc} visitId={state.pendingDeparture.visitId} index={state.visits.length} onSaved={onSaved}/></div>}
  {state.returnPunch&&!state.visits.some(visit=>visit.returned?.at===state.returnPunch?.at)&&point('历史回程（到访归属未确定）',state.returnPunch)}
 </details>;
}
