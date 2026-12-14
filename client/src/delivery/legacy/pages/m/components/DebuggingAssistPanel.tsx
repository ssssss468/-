import {useState} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {axiosForBackend as http} from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {toast} from 'sonner';
import {Button} from '@client/src/delivery/legacy/components/ui/button';
import {getErrorMessage} from '@client/src/delivery/legacy/utils/api-error';
interface AssistInfo{ticketId:string;revision:number;canAssist:boolean;debugStaffId:string;debugStaffName:string|null;assistDebugStaffId:string;assistDebugStaffName:string|null;options:{id:string;name:string}[]}
const base='/api/delivery-migrated/debugging/tickets/';
/** 调试服务商派单面板：查看调试服务商、施工组填写协助调试服务商（回填工单并通知本人）、显式触发调试转派通知。PC/H5 共用。 */
export default function DebuggingAssistPanel({ticketId}:{ticketId:string}){
 const cache=useQueryClient(),[staffId,setStaffId]=useState(''),key=['debugging-assist',ticketId];
 const query=useQuery({queryKey:key,queryFn:async()=>(await http.get<AssistInfo>(base+ticketId+'/assist-debug')).data,retry:false});
 const refresh=async()=>{await Promise.all([cache.invalidateQueries({queryKey:key}),cache.invalidateQueries({queryKey:['delivery-fields',ticketId]}),cache.invalidateQueries({queryKey:['ticket',ticketId]}),cache.invalidateQueries({queryKey:['my-work']})]);};
 const assign=useMutation({mutationFn:async()=>(await http.post<AssistInfo>(base+ticketId+'/assist-debug',{revision:query.data!.revision,staffId})).data,onSuccess:async()=>{setStaffId('');toast.success('协助调试服务商已回填工单并通知本人');await refresh();},onError:e=>toast.error(getErrorMessage(e,'协助调试派单失败'))});
 const notify=useMutation({mutationFn:async()=>(await http.post<{ticketId:string;debugStaffId:string}>(base+ticketId+'/reassign-notify',{})).data,onSuccess:()=>{toast.success('已触发调试转派通知');void refresh();},onError:e=>toast.error(getErrorMessage(e,'转派通知触发失败'))});
 if(query.isLoading)return <p className="text-sm text-muted-foreground">正在读取调试服务商信息…</p>;
 const info=query.data;if(!info)return <p className="text-sm text-muted-foreground">{getErrorMessage(query.error,'调试服务商信息读取失败')}</p>;
 return <section className="space-y-2 rounded-xl border bg-background p-4"><h3 className="font-semibold">调试服务商派单</h3><p className="text-sm">调试服务商：{info.debugStaffName||'未指定'}</p><p className="text-sm">协助调试服务商：{info.assistDebugStaffName||'未指定'}</p>{info.canAssist?<>
  <label className="block space-y-1 text-sm"><span>协助调试服务商</span><select aria-label="协助调试服务商" className="w-full rounded border bg-background p-2" value={staffId} onChange={e=>setStaffId(e.target.value)}><option value="">请选择</option>{info.options.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
  <div className="flex flex-wrap gap-2"><Button disabled={assign.isPending||!staffId} onClick={()=>assign.mutate()}>{assign.isPending?'正在提交…':'提交协助调试服务商'}</Button><Button variant="outline" disabled={notify.isPending} onClick={()=>notify.mutate()}>转派通知</Button></div>
 </>:<p className="text-xs text-muted-foreground">仅本工单施工服务商或管理人员可指派协助调试服务商及触发转派通知。</p>}</section>;
}
