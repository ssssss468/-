import './legacy/pages/m/mobile.css';
import {useState} from 'react';
import {useParams} from 'react-router-dom';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {axiosForBackend as http} from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import type {DebuggingDocument} from '@shared/delivery-source/debugging-execution';
import DebuggingExecutionPanel from './legacy/pages/m/components/DebuggingExecutionPanel';
import {Button} from '@client/src/components/ui/button';
import {Textarea} from '@client/src/components/ui/textarea';
import {toast} from 'sonner';
import {getErrorMessage} from './legacy/utils/api-error';
interface ReviewInfo{ticket:{id:string;ticketNo:string;title:string;currentNode:string;status:string};execution:DebuggingDocument;revision:number;canReview:boolean}
/** 调试执行工单审核页（调试审核群成员办理）：仅群成员可读取与提交，审核结果走服务端现有 review 分支。 */
export default function DebuggingReviewPage(){const {id}=useParams(),cache=useQueryClient(),url='/api/delivery-migrated/debugging/tickets/'+id+'/review';const [result,setResult]=useState(''),[reason,setReason]=useState('');
 const query=useQuery({queryKey:['debugging-review',id],queryFn:async()=>(await http.get<ReviewInfo>(url)).data,retry:false,refetchOnWindowFocus:'always'});
 const action=useMutation({mutationFn:async()=>(await http.post<ReviewInfo>(url,{revision:query.data!.revision,approve:result==='approved',reason})).data,onSuccess:async(data)=>{cache.setQueryData(['debugging-review',id],data);await Promise.all(['debugging-execution','my-work','ticket','tickets'].map(key=>cache.invalidateQueries({queryKey:[key]})));toast.success('审核结果已提交');},onError:e=>toast.error(getErrorMessage(e,'审核提交失败'))});
 if(query.isLoading)return <p className="p-6">正在读取调试执行工单…</p>;if(!query.data)return <p className="p-6">{getErrorMessage(query.error,'无权查看调试审核')}</p>;const doc=query.data;
 return <main className="delivery-mobile delivery-review mx-auto max-w-4xl space-y-5 p-4"><h1 className="text-xl font-semibold">调试执行工单审核</h1><p>{doc.ticket.ticketNo} · {doc.ticket.title}</p><DebuggingExecutionPanel ticketId={doc.ticket.id} readOnly reviewAccess beforeHistory={doc.canReview?<section className="space-y-3 rounded border p-4"><label className="block">审核结果<select aria-label="审核结果" className="ml-3 rounded border p-2" value={result} onChange={e=>setResult(e.target.value)}><option value="">请选择</option><option value="approved">通过</option><option value="rejected">不通过</option></select></label>{result==='rejected'&&<label className="block">不通过原因<Textarea value={reason} maxLength={4000} onChange={e=>setReason(e.target.value)}/></label>}<Button disabled={action.isPending||!result||(result==='rejected'&&!reason.trim())} onClick={()=>action.mutate()}>{action.isPending?'正在提交…':'提交审核结果'}</Button></section>:<p>当前无待审核资料，审核结果以工单记录为准。</p>}/></main>;
}
