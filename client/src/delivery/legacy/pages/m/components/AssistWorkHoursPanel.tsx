import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { toast } from 'sonner';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
import { formatAssistWorkSpan, type AssistWorkRange } from '@shared/delivery-source/assist-work-hours';
type Value={startAt:string;endAt:string};
const toLocalInput=(date:Date)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(date).replace(' ','T');
const initialSpan=():Value=>{const end=new Date(Math.floor(Date.now()/60000)*60000);return {startAt:toLocalInput(new Date(end.getTime()-3600000)),endAt:toLocalInput(end)};};
const toSpan=(value:AssistWorkRange|null):Value|null=>{
 if(!value)return null;
 if('startAt' in value)return {startAt:value.startAt,endAt:value.endAt};
 return {startAt:value.date+'T'+value.startTime,endAt:value.date+'T'+value.endTime};
};
function HoursForm({ticketId,revision,initial,refresh}:{ticketId:string;revision:number;initial:AssistWorkRange|null;refresh:()=>Promise<void>}){
 const [value,setValue]=useState<Value>(()=>toSpan(initial)??initialSpan());
 const [requestId]=useState(()=>crypto.randomUUID());
 const mutation=useMutation({mutationFn:async()=>(await http.post('/api/delivery-migrated/debugging/tickets/'+ticketId+'/assist-work-hours',{...value,revision,requestId})).data,onSuccess:async()=>{toast.success('执行工时已保存');await refresh();},onError:e=>toast.error(getErrorMessage(e,'执行工时保存失败'))});
 const invalidOrder=!!value.startAt&&!!value.endAt&&value.endAt<=value.startAt;
 return <form className="space-y-4" onSubmit={e=>{e.preventDefault();mutation.mutate();}}>
  <div className="grid gap-3 sm:grid-cols-2">
   <label className="space-y-1 text-sm"><span>开始时间</span><Input aria-label="开始时间" required type="datetime-local" disabled={mutation.isPending} value={value.startAt} onChange={e=>setValue({...value,startAt:e.target.value})}/></label>
   <label className="space-y-1 text-sm"><span>结束时间</span><Input aria-label="结束时间" required type="datetime-local" disabled={mutation.isPending} value={value.endAt} onChange={e=>setValue({...value,endAt:e.target.value})}/></label>
  </div>
  <p className="text-xs text-muted-foreground">支持跨天时段，按北京时间记录。</p>
  {invalidOrder&&<p role="alert" className="text-sm text-destructive">结束时间须晚于开始时间</p>}
  <Button className="min-h-11" type="submit" disabled={mutation.isPending||!value.startAt||!value.endAt||invalidOrder}>{mutation.isPending?'保存中…':'保存执行工时'}</Button>
 </form>;
}
export default function AssistWorkHoursPanel({ticketId}:{ticketId:string}){
 const cache=useQueryClient(),key=['assist-work-hours',ticketId];
 const query=useQuery({queryKey:key,queryFn:async()=>(await http.get<{revision:number;canEdit:boolean;value:AssistWorkRange|null}>('/api/delivery-migrated/debugging/tickets/'+ticketId+'/assist-work-hours')).data,retry:false,refetchOnWindowFocus:false});
 if(query.isPending)return <p role="status">正在读取执行工时…</p>;
 if(query.isError)return <div role="alert">{getErrorMessage(query.error,'执行工时读取失败')}<Button variant="outline" onClick={()=>void query.refetch()}>重试</Button></div>;
 return <section className="space-y-4 rounded-xl border bg-background p-4" aria-label="协助调试执行工时"><h2 className="text-lg font-semibold">执行工时</h2>
 {query.data.canEdit?<HoursForm key={query.data.revision} ticketId={ticketId} revision={query.data.revision} initial={query.data.value} refresh={async()=>{await Promise.all([cache.invalidateQueries({queryKey:key}),cache.invalidateQueries({queryKey:['my-work']})]);}}/>:<p>{query.data.value?formatAssistWorkSpan(query.data.value):'未填写'}</p>}
 </section>;
}
