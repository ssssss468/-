import { useQuery } from '@tanstack/react-query';
import { axiosForBackend as http } from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';
import type { SurveyApprovalResult } from '@shared/delivery-source/survey-approvals';
import { Button } from '@/components/ui/button';
import { getApiErrorMessage } from '@/lib/api-error';

export function SurveyApprovalLinks({ result }: { result?: SurveyApprovalResult }) {
  if(!result)return <p className="text-sm text-muted-foreground">暂未读取勘察工单审批流</p>;
  if(result.state!=='matched')return <p className="text-sm text-muted-foreground" role={result.state==='unavailable'?'status':undefined}>{result.message}</p>;
  return <ul className="space-y-2">{result.approvals.map(item=><li key={item.recordId} className="min-w-0 space-y-1 text-sm">
    {item.url?<UniversalLink to={item.url} target="_blank" rel="noreferrer" className="break-words text-primary hover:underline">{item.applicationNo||'查看完整审批流'}</UniversalLink>:<span>{item.applicationNo||item.flowName||'勘察工单审批流'}（源记录尚无有效审批链接）</span>}
    <p className="break-words text-xs text-muted-foreground">{[item.opportunityName,item.flowName,item.status].filter(Boolean).join(' · ')}</p>
  </li>)}</ul>;
}
export default function SurveyApprovalField({contractId}:{contractId?:string|null}){
  const query=useQuery({queryKey:['delivery-survey-approvals',contractId],enabled:!!contractId,retry:false,staleTime:30000,
    queryFn:async({signal})=>(await http.get<SurveyApprovalResult>('/api/delivery-migrated/delivery/contracts/'+contractId+'/survey-approvals',{signal})).data});
  if(!contractId)return <p className="text-sm text-muted-foreground">选择销售合同后自动查询</p>;
  if(query.isLoading)return <p className="text-sm text-muted-foreground">正在查询勘察工单审批流…</p>;
  return <div className="space-y-2">{query.isError?<p className="text-sm text-muted-foreground" role="status">{getApiErrorMessage(query.error)}</p>:<SurveyApprovalLinks result={query.data}/>}
    {(query.isError||query.data?.state==='unavailable')&&<Button type="button" variant="outline" size="sm" disabled={query.isFetching} onClick={()=>void query.refetch()}>重新读取</Button>}
  </div>;
}
