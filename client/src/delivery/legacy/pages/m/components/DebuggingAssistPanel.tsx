import {useState} from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {axiosForBackend as http} from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {toast} from 'sonner';
import {Loader2} from 'lucide-react';
import {Button} from '@client/src/delivery/legacy/components/ui/button';
import {SearchableOptionSelect} from '@client/src/delivery/SearchableOptionSelect';
import {getErrorMessage} from '@client/src/delivery/legacy/utils/api-error';
import DebuggingTransferActions from './DebuggingTransferActions';
interface AssistInfo{ticketId:string;revision:number;canAssist:boolean;assistBlockedReason?:string;canReassignNotify:boolean;debugStaffId:string;debugStaffName:string|null;assistDebugStaffId:string;assistDebugStaffName:string|null;options:{id:string;name:string;phone?:string}[]}
const base='/api/delivery-migrated/debugging/tickets/';
/** 调试服务商派单面板：查看调试服务商、填写协助调试服务商（回填工单并通知本人）、显式触发调试转派通知（已通知过可补发）。协助派单凡能打开本工单执行页面的人均可指派（canAssist）；转派通知仍仅管理人员或本工单施工服务商可触发（canReassignNotify），无权限时不显示按钮。PC/H5 共用。 */
export default function DebuggingAssistPanel({ticketId,transferBlocked=false}:{ticketId:string;transferBlocked?:boolean}){
 const cache=useQueryClient(),[staffId,setStaffId]=useState(''),key=['debugging-assist',ticketId];
 const query=useQuery({queryKey:key,queryFn:async()=>(await http.get<AssistInfo>(base+ticketId+'/assist-debug')).data,retry:false});
 const refresh=async()=>{await Promise.all([cache.invalidateQueries({queryKey:key}),cache.invalidateQueries({queryKey:['debugging-transfer',ticketId]}),cache.invalidateQueries({queryKey:['delivery-fields',ticketId]}),cache.invalidateQueries({queryKey:['ticket',ticketId]}),cache.invalidateQueries({queryKey:['my-work']})]);};
 const assign=useMutation({mutationFn:async()=>(await http.post<AssistInfo>(base+ticketId+'/assist-debug',{revision:query.data!.revision,staffId})).data,onSuccess:async()=>{setStaffId('');toast.success('协助调试服务商已回填工单并通知本人');await refresh();},onError:e=>toast.error(getErrorMessage(e,'协助调试派单失败'))});
 const notify=useMutation({mutationFn:async()=>(await http.post<{ticketId:string;debugStaffId:string}>(base+ticketId+'/reassign-notify',{})).data,onSuccess:()=>{toast.success('已触发调试转派通知');void refresh();},onError:e=>toast.error(getErrorMessage(e,'转派通知触发失败'))});
 if(query.isLoading)return <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true"/>正在读取调试服务商信息…</p>;
 if(query.isError||!query.data)return <div className="space-y-2 rounded-xl border bg-background p-4"><p className="text-sm text-destructive">{getErrorMessage(query.error,'调试服务商信息读取失败')}</p><Button variant="outline" disabled={query.isFetching} onClick={()=>void query.refetch()}>{query.isFetching?'正在读取…':'重试读取'}</Button></div>;
 const info=query.data;
 return <section className="space-y-2 rounded-xl border bg-background p-4"><h3 className="font-semibold">调试服务商派单</h3><p className="text-sm">调试服务商：{info.debugStaffName||'未指定'}</p><p className="text-sm">协助调试服务商：{info.assistDebugStaffName||'未指定'}</p>
 {!info.canAssist&&<p role="status" className="text-sm text-destructive">{info.assistBlockedReason||'无法确认协助调试指派条件，请刷新后重试'}</p>}
 {info.canAssist&&<label className="block space-y-1 text-sm"><span>协助调试服务商</span><SearchableOptionSelect ariaLabel="协助调试服务商" placeholder="请选择" value={staffId} onChange={setStaffId} options={info.options}/></label>}
 {(info.canAssist||info.canReassignNotify)&&<div className="flex flex-wrap gap-2">{info.canAssist&&<Button disabled={assign.isPending||!staffId} onClick={()=>assign.mutate()}>{assign.isPending?'正在提交…':'提交协助调试服务商'}</Button>}{info.canReassignNotify&&<Button variant="outline" disabled={notify.isPending} onClick={()=>notify.mutate()}>{notify.isPending?'正在补发…':'补发调试通知'}</Button>}</div>}
 <DebuggingTransferActions ticketId={ticketId} refresh={refresh} blocked={transferBlocked}/>
 </section>;
}
