import {useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
import {axiosForBackend as http} from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';
import {REVIEW_SCENES,type ReviewSceneRecord} from '@shared/delivery-source/review-scenes';
import type {TicketDetail} from '@shared/delivery-source/api.interface';
import {Button} from '@client/src/delivery/legacy/components/ui/button';
import {getErrorMessage} from '@client/src/delivery/legacy/utils/api-error';
import MyWorkPage from './MyWorkPage';
export default function ReviewScenesPage({pc=false}:{pc?:boolean}){
 const [params]=useSearchParams();
 if(pc)return <PCReviewScenesPage/>;
 const sceneId=params.get('scene')||'all',role=params.get('role')==='trainer'?'trainer':'worker';
 return <MyWorkPage key={sceneId+role} review={{sceneId,role,gps:params.get('gps')==='failure'?'failure':'success'}}/>;
}
function PCReviewScenesPage(){
 const [params]=useSearchParams(),cache=useQueryClient(),[sceneId,setSceneId]=useState(params.get('scene')||REVIEW_SCENES[0].id),[message,setMessage]=useState('');
 const query=useQuery({queryKey:['review-scenes'],queryFn:async()=>(await http.get<{records:ReviewSceneRecord[]}>('/api/delivery-migrated/review-scenes')).data,retry:false,refetchInterval:10000});
 const mapping=query.data?.records.find(r=>r.sceneId===sceneId),detail=useQuery({queryKey:['review-scene',sceneId],queryFn:async()=>(await http.get<{ticket:TicketDetail}>('/api/delivery-migrated/review-scenes/'+sceneId)).data,enabled:!!mapping,retry:false,refetchInterval:5000});
 const create=useMutation({mutationFn:async(all:boolean)=>{const scenes=all?REVIEW_SCENES:REVIEW_SCENES.filter(s=>s.id===sceneId);for(const [i,scene]of scenes.entries()){setMessage('PC创建中 '+(i+1)+'/'+scenes.length+'：'+scene.label);await http.post('/api/delivery-migrated/review-scenes/'+scene.id+'/create');await cache.invalidateQueries({queryKey:['review-scenes']});}setMessage('PC建单完成');},onError:e=>setMessage(getErrorMessage(e,'创建失败，可重试；已创建场景不重复建单'))});
 const fixture=useMutation({mutationFn:async(kind:string)=>http.post('/api/delivery-migrated/review-scenes/'+sceneId+'/pc-fixture/'+kind),onSuccess:()=>cache.invalidateQueries({queryKey:['review-scene',sceneId]}),onError:e=>setMessage(getErrorMessage(e,'评审动作失败'))});
 const data=detail.data;
 return <main className="space-y-5 p-8"><h1 className="text-xl font-semibold">PC评审场景与测试工单</h1><p className="text-sm text-muted-foreground">仅管理员评审使用。列表只读取登记过的评审场景，普通PC新建工单不会自动进入样例集合。合同、地址、清单和定位均为明确标记的样例，预览角色代替样例人员查看任务。正式本人任务按实际登录人员分工展示。</p><nav aria-label="正式交付工单入口" className="flex flex-wrap gap-4 text-sm text-primary"><Link to="/delivery/m">正式本人任务</Link><Link to="/delivery/m/home">手机建单与全部已提交工单</Link><Link to="/delivery/tickets/delivery">PC交付工单</Link></nav><label className="block space-y-2">评审场景<select className="w-full rounded border bg-background p-3" value={sceneId} onChange={e=>setSceneId(e.target.value)}>{REVIEW_SCENES.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></label><div className="flex gap-3"><Button disabled={create.isPending} onClick={()=>create.mutate(false)}>创建本场景评审工单</Button><Button variant="outline" disabled={create.isPending} onClick={()=>create.mutate(true)}>创建全部评审场景</Button></div>{message&&<p>{message}</p>}{query.isError&&<p>{getErrorMessage(query.error,'读取失败')}</p>}<p>已创建 {query.data?.records.length??0}/{REVIEW_SCENES.length} 个场景</p>{mapping?<section className="space-y-3 rounded-xl border bg-background p-4"><strong>{mapping.ticketNo}</strong><p>工单ID：{mapping.ticketId}</p><div className="flex flex-wrap gap-3"><Link to={'/delivery/tickets/'+mapping.ticketId} className="text-primary">PC查看/修改</Link><Link to={'/delivery/m/work/'+mapping.ticketId} className="text-primary">正式H5（按登录人员权限）</Link><Link to={'/delivery/m/review?scene='+sceneId+'&role=worker'} className="text-primary">预览施工人员任务列表</Link><Link to={'/delivery/m/review?scene='+sceneId+'&role=trainer'} className="text-primary">预览调试人员任务列表</Link></div></section>:<p>本场景尚未创建，请在PC创建。</p>}{data&&<div className="flex gap-3">{data.ticket.currentNode==='debugging'&&data.ticket.status==='pending_subsystem'&&<Button disabled={fixture.isPending} onClick={()=>fixture.mutate('subsystem')}>PC创建并关联评审子系统</Button>}{data.ticket.status==='pending_customer_acceptance'&&<Button disabled={fixture.isPending} onClick={()=>fixture.mutate('customer')}>PC模拟客户提交结果</Button>}</div>}{data&&<details className="rounded border p-4"><summary>操作日志 {data.ticket.logs.length} 条 / 执行记录 {data.ticket.execRecords.length} 条</summary>{data.ticket.logs.slice(0,10).map(log=><p key={log.id} className="text-sm">{log.content}</p>)}</details>}</main>;
}
