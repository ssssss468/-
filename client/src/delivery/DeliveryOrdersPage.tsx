import {useEffect} from 'react';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import {axiosForBackend as http} from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {Link} from 'react-router-dom';
import TicketsPage from './legacy/pages/tickets/TicketsPage';
import {Button} from '@/components/ui/button';
import {getApiErrorMessage} from '@/lib/api-error';
import './delivery-layout.css';
interface DirectoryStatus {state:'syncing'|'ready'|'error'|'idle';message:string|null;updatedAt:number|null}
export default function DeliveryOrdersPage() {
  const cache=useQueryClient();
  const q=useQuery({queryKey:['delivery-directory'],queryFn:async()=>(await http.post<DirectoryStatus>('/api/delivery-migrated/directory/refresh',{})).data,retry:false,staleTime:60000,refetchInterval:query=>query.state.data?.state==='syncing'?3000:false});
  useEffect(()=>{if(q.data?.state==='ready')for(const key of ['delivery-create-contracts','delivery-create-projects','archive-options'])void cache.invalidateQueries({queryKey:[key]});},[cache,q.data?.state,q.data?.updatedAt]);
  const retry=async()=>{await http.post('/api/delivery-migrated/directory/refresh',{retry:true});await q.refetch();};
  return <div className="delivery-module">
    {(q.isLoading||q.data?.state==='syncing')&&<p className="text-sm text-muted-foreground">正在更新交付项目与人员目录…</p>}
    {(q.isError||q.data?.state==='error')&&<section className="flex items-center gap-4 text-sm"><p role="alert">{q.data?.message||getApiErrorMessage(q.error,'交付基础资料读取失败，已保存的工单仍可查看')}</p><Button variant="outline" onClick={()=>void retry().catch(()=>q.refetch())}>重新读取目录</Button></section>}
    <nav className="flex flex-wrap justify-end gap-x-5 gap-y-2 text-sm text-primary" aria-label="交付模块入口"><button disabled={q.data?.state==='syncing'} onClick={()=>void retry().catch(()=>q.refetch())}>更新基础资料</button><Link to="/delivery/association-settings">项目关联设置</Link><Link to="/delivery/m/home">手机建单与已提交工单</Link><Link to="/delivery/m">正式本人任务</Link><Link to="/delivery/review-scenes">管理员评审样例</Link></nav>
    <div className="flex justify-end py-2"><Link className="text-sm text-primary underline" to="/delivery/debugging-assist">协助调试派单触发</Link></div>
    <TicketsPage ticketType="delivery"/>
  </div>;
}
