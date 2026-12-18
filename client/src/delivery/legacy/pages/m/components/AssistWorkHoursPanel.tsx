import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { toast } from 'sonner';
import { getErrorMessage } from '@client/src/delivery/legacy/utils/api-error';
type Value={date:string;startTime:string;endTime:string};
function HoursForm({ticketId,revision,initial,refresh}:{ticketId:string;revision:number;initial:Value|null;refresh:()=>Promise<void>}){
 const [value,setValue]=useState<Value>(initial??{date:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),startTime:'',endTime:''});
 const [requestId]=useState(()=>crypto.randomUUID());
 const mutation=useMutation({mutationFn:async()=>(await http.post('/api/delivery-migrated/debugging/tickets/'+ticketId+'/assist-work-hours',{...value,revision,requestId})).data,onSuccess:async()=>{toast.success('执行工时已保存');await refresh();},onError:e=>toast.error(getErrorMessage(e,'执行工时保存失败'))});
 return <form className="space-y-4" onSubmit={e=>{e.preventDefault();mutation.mutate();}}>
  <div className="grid gap-3 sm:grid-cols-3">
   <label className="space-y-1 text-sm"><span>日期</span><Input aria-label="日期" required type="date" disabled={mutation.isPending} value={value.date} onChange={e=>setValue({...value,date:e.target.value})}/></label>
   <label className="space-y-1 text-sm"><span>开始时刻</span><Input aria-label="开始时刻" required type="time" disabled={mutation.isPending} value={value.startTime} onChange={e=>setValue({...value,startTime:e.target.value})}/></label>
   <label className="space-y-1 text-sm"><span>结束时刻</span><Input aria-label="结束时刻" required type="time" disabled={mutation.isPending} value={value.endTime} onChange={e=>setValue({...value,endTime:e.target.value})}/></label>
  </div>
  {value.startTime&&value.endTime&&value.endTime<=value.startTime&&<p role="alert" className="text-sm text-destructive">结束时刻须晚于开始时刻</p>}
  <Button className="min-h-11" type="submit" disabled={mutation.isPending||!value.date||!value.startTime||!value.endTime||value.endTime<=value.startTime}>{mutation.isPending?'保存中…':'保存执行工时'}</Button>
 </form>;
}
export default function AssistWorkHoursPanel({ticketId}:{ticketId:string}){
 const cache=useQueryClient(),key=['assist-work-hours',ticketId];
 const query=useQuery({queryKey:key,queryFn:async()=>(await http.get<{revision:number;canEdit:boolean;value:Value|null}>('/api/delivery-migrated/debugging/tickets/'+ticketId+'/assist-work-hours')).data,retry:false,refetchOnWindowFocus:false});
 if(query.isPending)return <p role="status">正在读取执行工时…</p>;
 if(query.isError)return <div role="alert">{getErrorMessage(query.error,'执行工时读取失败')}<Button variant="outline" onClick={()=>void query.refetch()}>重试</Button></div>;
 return <section className="space-y-4 rounded-xl border bg-background p-4" aria-label="协助调试执行工时"><h2 className="text-lg font-semibold">执行工时</h2>
 {query.data.canEdit?<HoursForm key={query.data.revision} ticketId={ticketId} revision={query.data.revision} initial={query.data.value} refresh={async()=>{await Promise.all([cache.invalidateQueries({queryKey:key}),cache.invalidateQueries({queryKey:['my-work']})]);}}/>:<p>{query.data.value?`${query.data.value.date} ${query.data.value.startTime}—${query.data.value.endTime}`:'未填写'}</p>}
 </section>;
}
