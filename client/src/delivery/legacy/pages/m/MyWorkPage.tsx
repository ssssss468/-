import './mobile.css';
import AssistWorkHoursPanel from './components/AssistWorkHoursPanel';
import MobileProviderDispatchDialog from './components/MobileProviderDispatchDialog';
import {ChevronLeft, ChevronDown, Loader2, MapPin, RefreshCw, SlidersHorizontal} from 'lucide-react';
import type { ExecutionGuard } from '../ticket-detail/useExecutionGuard';
import { toast } from 'sonner';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@client/src/components/ui/tabs';
import WorkInfoDetails, { WorkSubmissionRecords } from './components/WorkInfoDetails';
import { TicketTimeline } from '../ticket-detail/TicketTimeline';
import type {MobileWorkInfo} from '@shared/delivery-source/mobile-work-info';
import {mobileTaskProgress} from '@shared/delivery-source/mobile-task-progress';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@client/src/delivery/legacy/components/ui/dialog';
import AcceptanceExecutionPanel from './components/AcceptanceExecutionPanel';
import {useEffect,useRef,useState} from 'react';import {Link,useNavigate,useParams,useSearchParams} from 'react-router-dom';import {useQuery,useQueryClient} from '@tanstack/react-query';import {axiosForBackend as http} from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';import type {TicketDetail} from '@shared/delivery-source/api.interface';import {visibleDeliveryNodeStatuses} from '@shared/delivery-source/node-status';import type {DeliveryNodeStatus} from '@shared/delivery-source/node-status';import {Button} from '@client/src/delivery/legacy/components/ui/button';import {Input} from '@client/src/delivery/legacy/components/ui/input';import BriefingPanel from './components/BriefingPanel';import ConstructionExecutionPanel from '../ticket-detail/ConstructionExecutionPanel';import DebuggingExecutionPanel from './components/DebuggingExecutionPanel';import {getErrorMessage} from '@client/src/delivery/legacy/utils/api-error';
interface Work{ sceneLabel?:string;sceneId?:string;id:string;ticketNo:string;contractNo?:string|null;nodeStatuses?:DeliveryNodeStatus[];projectName:string|null;serviceAddress:string|null;createdAt:string;tasks:{id:string;label:string;complete?:boolean;progress?:string;skipped?:boolean}[];context:TicketDetail;info?:MobileWorkInfo;viewOnly?:boolean;availableActions?:string[];detail?:TicketDetail; }
interface MobileIdentity {userId:string;staffId:string|null;staffName:string|null;canManage:boolean;canCreate?:boolean;}
const LIST_PAGE_SIZE=30;
const visibleWork=(work:Work):Work=>({...work,tasks:work.tasks.filter(task=>!task.skipped)});
type TaskType='construction'|'debugging'|'acceptance';
const groups=[['construction','施工任务'],['debugging','调试任务'],['acceptance','验收任务']];
const NODE_TABS:{value:TaskType;label:string}[]=[{value:'construction',label:'施工'},{value:'debugging',label:'调试'},{value:'acceptance',label:'验收'}];
const nodeStatusTone=(code?:string)=>code==='completed'?'bg-emerald-100 text-emerald-700':code==='in_progress'?'bg-blue-100 text-blue-700':code==='skipped'||code==='cancelled'?'bg-slate-200 text-slate-600':code?.startsWith('pending')?'bg-amber-100 text-amber-800':'bg-slate-100 text-slate-600';
const belongs=(id:string,group:string)=>group==='construction'?['signature','construction'].includes(id):id===group;
function preferredTask(tasks:Work['tasks'],task:string,category:string) {
 const group=tasks.filter(item=>belongs(item.id,category));
 return tasks.find(item=>item.id===task)??group.find(item=>!item.complete)??group[0]??tasks.find(item=>!item.complete)??tasks[0];
}
export interface ReviewPreview {sceneId:string;role:'worker'|'trainer';gps:string;}
export default function MyWorkPage({review:baseReview}:{review?:ReviewPreview}={}){
 const scrollPage=useRef<HTMLElement>(null);
 const [guard,setGuard]=useState<ExecutionGuard>();
 const [dispatch,setDispatch]=useState<'construction'|'debugging'|null>(null);
 const navigate=useNavigate();
 const [leave,setLeave]=useState<(()=>void)|null>(null);
 function requestLeave(next:()=>void){
   if(guard==='busy'){toast.info('正在处理，请稍后再切换。');return;}
   if(guard==='unsaved'){setLeave(()=>next);return;}
   next();
 }
 const discardDialog=<Dialog open={!!leave} onOpenChange={open=>{if(!open)setLeave(null);}}>
   <DialogContent className="delivery-dialog">
     <DialogHeader><DialogTitle>离开当前任务？</DialogTitle></DialogHeader>
     <p className="text-sm">资料尚未暂存。离开后，本次修改将丢失。</p>
     <div className="flex flex-wrap justify-end gap-2">
       <Button variant="outline" onClick={()=>{setLeave(null);leave?.();}}>放弃修改</Button>
       <Button onClick={()=>setLeave(null)}>继续填写</Button>
     </div>
   </DialogContent>
 </Dialog>;
 const [params,setParams]=useSearchParams();
 const category=params.get('category')||'';
 const [expanded,setExpanded]=useState(false);
 const {id:pathId}=useParams(),id=baseReview?params.get('work')||undefined:pathId;
 const [keyword,setKeyword]=useState(params.get('keyword')||''),[project,setProject]=useState(params.get('project')||''),[address,setAddress]=useState(params.get('address')||'');
 const [contract,setContract]=useState(params.get('contract')||'');
 const task=params.get('task')==='briefing'&&baseReview?.role==='worker'?'signature':params.get('task')||'';
 const initialType=params.get('type'),[filterType,setFilterType]=useState<TaskType|''>(['construction','debugging','acceptance'].includes(initialType||'')?initialType as TaskType:'');
 const [progress,setProgress]=useState(params.get('progress')||'');
 const review=baseReview,cache=useQueryClient();
 const identity=useQuery({
   queryKey:['mobile-work-context'],
   queryFn:async()=>(await http.get<MobileIdentity>('/api/delivery-migrated/mobile-work/context')).data,
   enabled:!review,retry:false,staleTime:0,gcTime:0,refetchOnMount:'always',refetchOnWindowFocus:!id,
 });
 // A new mount verifies the platform identity before displaying cached task data.
 const identityReady=!!review||(identity.isSuccess&&identity.isFetchedAfterMount&&!identity.isFetching);
 const executionLink=!!task||!!category;
 const manages=!review&&!!identity.data?.canManage;
 const [listLimit,setListLimit]=useState(LIST_PAGE_SIZE);
 const [detailTab,setDetailTab]=useState<'info'|'execution'|'operations'>('info');
 const info=params.get('view')==='info';
 useEffect(()=>{setDetailTab('info');},[id]);
 useEffect(()=>{scrollPage.current?.scrollTo({top:0});},[id,info]);
  const query=useQuery({
   queryKey:['my-work',review?'review':identity.data?.userId,id,review?.sceneId,review?.role,id&&info?'detail':'task'],
   queryFn:async()=>{
     if(review){
       const items=(await http.get<Work[]>('/api/delivery-migrated/review-scenes/mobile-work?role='+review.role)).data;
       if(id){const found=items.find(item=>item.id===id);if(!found)throw Error('该工单不属于当前评审角色');return found;}
       return items;
     }
     return (await http.get<Work|Work[]>('/api/delivery-migrated/mobile-work'+(id?'/'+id:''),id?{params:{includeDetail:info?'1':'0'}}:undefined)).data;
   },
   enabled:identityReady,retry:false,refetchOnWindowFocus:guard?false:'always',refetchOnMount:'always',refetchInterval:id&&!guard&&!info?10000:false,
 });
 async function refreshList(){
   if(id)return;
   if(review){await query.refetch();return;}
   const context=await identity.refetch();
   if(context.isSuccess)await cache.invalidateQueries({queryKey:['my-work',context.data.userId]});
 }
 useEffect(()=>{
   if(id)return;
   const visible=()=>{if(document.visibilityState==='visible')void refreshList();};
   document.addEventListener('visibilitychange',visible);
   return()=>document.removeEventListener('visibilitychange',visible);
 },[id,review?.sceneId,review?.role,identity.refetch,query.refetch,cache]);
 useEffect(()=>{
   if(id)return;
   const next=new URLSearchParams(params);
   for(const [key,value]of Object.entries({keyword,project,contract,address,type:filterType,progress})){
     if(value)next.set(key,value);else next.delete(key);
   }
   if(next.toString()!==params.toString())setParams(next,{replace:true});
 },[id,keyword,project,address,filterType,progress,params,setParams]);
 const list=identityReady&&!query.isError&&Array.isArray(query.data)?query.data.map(visibleWork).filter(w=>w.tasks.length||w.viewOnly):[];
 const work=identityReady&&!query.isError&&query.data&&!Array.isArray(query.data)?visibleWork(query.data):null;
 const selected=work?preferredTask(work.tasks,task,category):undefined;
 const unavailableTask=!!work&&(task?!work.tasks.some(item=>item.id===task):!!category&&!work.tasks.some(item=>belongs(item.id,category)));
 function setTask(nextTask:string) {
   const next=new URLSearchParams(params);
   next.set('task',nextTask);
   const group=groups.find(([value])=>belongs(nextTask,value))?.[0];
   if(group)next.set('category',group);else next.delete('category');
   setParams(next);
 }
 useEffect(()=>{
   if(!work||!selected||unavailableTask||info)return;
   const next=new URLSearchParams(params);
   next.set('task',selected.id);
   const group=groups.find(([value])=>belongs(selected.id,value))?.[0];
   if(group)next.set('category',group);
   if(next.toString()!==params.toString())setParams(next,{replace:true});
 },[work?.id,selected?.id,unavailableTask,info,params,setParams]);
 const workLink=(workId?:string,showInfo=false)=>{
   const q=new URLSearchParams();
   if(category)q.set('category',category);
   const target=workId===work?.id?work:list.find(item=>item.id===workId);
   const targetTask=target?preferredTask(target.tasks,workId===work?.id?selected?.id||'':'',filterType||category):undefined;
   if(targetTask){
     q.set('task',targetTask.id);
     const group=groups.find(([value])=>belongs(targetTask.id,value))?.[0];
     if(group)q.set('category',group);
   }
   for(const [key,value]of Object.entries({keyword,project,contract,address,type:filterType,progress}))if(value)q.set(key,value);
   if(showInfo)q.set('view','info');
   if(!review)return (workId?'/delivery/m/work/'+workId:'/delivery/m')+'?'+q.toString();
   q.set('scene',review.sceneId);q.set('role',review.role);q.set('gps',review.gps);
   if(workId)q.set('work',workId);
   return '/delivery/m/review?'+q.toString();
 };
 const contractText=contract.trim().toLowerCase(),addressText=address.trim().toLowerCase();
 const filtered=list.filter(w=>w.ticketNo.includes(keyword)&&(w.projectName??'').includes(project)&&(w.serviceAddress??'').toLowerCase().includes(addressText)&&(!contractText||(w.contractNo??'').toLowerCase().includes(contractText))&&(!filterType&&!progress||w.tasks.some(t=>(!filterType||belongs(t.id,filterType))&&(!progress||(t.progress||(t.complete?'已完成':'—'))===progress))));
 const itemsByNode:Record<TaskType,Work[]>={construction:[],debugging:[],acceptance:[]};
 filtered.forEach(w=>{const statuses=visibleDeliveryNodeStatuses(w.nodeStatuses??[]);if(!statuses.length){itemsByNode.construction.push(w);itemsByNode.debugging.push(w);itemsByNode.acceptance.push(w);return;}statuses.forEach(status=>{itemsByNode[status.node].push(w);});});
 const [draft,setDraft]=useState({keyword:'',project:''});
 const taskTypeLabel=groups.find(([type])=>type===filterType)?.[1]||'';
 const activeFilters=[keyword&&'编号 '+keyword,project&&'项目 '+project,contract&&'合同 '+contract,address&&'地址 '+address,filterType?`任务类型 ${taskTypeLabel}`:'',progress].filter(Boolean);
 function reset(){setKeyword('');setProject('');setContract('');setAddress('');setFilterType('');setProgress('');setExpanded(false);}
 const roles=groups.filter(([group])=>work?.tasks.some(t=>belongs(t.id,group)));
 const availableActions:string[]=work?.availableActions??[];
 const canReviewConstruction=availableActions.includes('construction:review');
 const canReviewExternalDebugging=availableActions.includes('debugging:review');
 const canTransferConstruction=availableActions.includes('construction:transfer');
 const canTransferDebugging=availableActions.includes('debugging:transfer');
 const canExecuteDebugging=availableActions.includes('debugging:execute');
 const showProviderActions=canReviewConstruction||canReviewExternalDebugging||canTransferConstruction||canTransferDebugging;
 const debuggingPanelShown=!info&&selected?.id==='debugging'&&!selected.label.startsWith('协助调试');
 const summary=(w:Work)=><>
   <h2 className="text-base font-semibold">{w.projectName||'未关联项目'}</h2>
   <p className="text-xs text-muted-foreground">{w.ticketNo}{review&&w.sceneLabel&&` · ${w.sceneLabel}`}</p>
   <p className="flex items-start gap-1 text-sm text-muted-foreground"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden/>{w.serviceAddress||'未填写地址'}</p>
 </>;
 return <main ref={scrollPage} className={'delivery-mobile work-page mx-auto min-h-screen w-full min-w-0 space-y-3 '+(id?'max-w-4xl':'max-w-xl')}>
   <header className="flex flex-wrap items-center justify-between gap-2">
     {!id&&!review&&identityReady&&identity.data?.canCreate===true&&<Link to="/delivery/m/start" aria-label="返回客户端首页" className="inline-flex min-h-11 min-w-11 items-center justify-center text-primary"><ChevronLeft size={20}/></Link>}
     {id&&<Link onClick={e=>{if(guard){e.preventDefault();requestLeave(()=>navigate(workLink()));}}} to={workLink()} className="inline-flex min-h-11 items-center text-sm text-primary"><ChevronLeft size={18}/>返回我的任务</Link>}
     <h1 className={id?'text-base font-semibold':'flex-1 text-xl font-semibold'}>{id?(info?'工单详情':'我的任务'):'我的任务'}</h1>

     {!id&&identityReady&&!query.isLoading&&!query.isError&&<span role="status" className="text-sm text-muted-foreground">共 {filtered.length} 条</span>}
     {!id&&identityReady&&!query.isLoading&&(query.isFetching||(!review&&identity.isFetching))&&<span role="status" className="flex items-center gap-1 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true"/>正在刷新…</span>}
     {!id&&<Button variant="ghost" aria-label={query.isFetching||(!review&&identity.isFetching)?'正在刷新工单':'刷新工单'} title="刷新工单" className="min-h-11 min-w-11 shrink-0" disabled={query.isFetching||!review&&identity.isFetching} onClick={()=>void refreshList()}><RefreshCw size={18} className={query.isFetching||(!review&&identity.isFetching)?'animate-spin':''}/></Button>}
   </header>
   {review?<section aria-label="评审预览范围" className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
     <p className="font-medium">管理员评审 · PC测试工单</p>
     <p>当前预览{review.role==='worker'?'施工':'调试'}样例人员的任务，仅展示已登记的评审场景。普通PC新建工单请在正式入口按当前登录人员权限查看。</p>
     <nav aria-label="正式工单入口" className="flex flex-wrap gap-4">
       <Link to="/delivery/m" className="underline">正式本人任务</Link>
       <Link to="/delivery/m/home" className="underline">手机建单与已提交工单（管理权限）</Link>
     </nav>
   </section>:<>
     {identityReady&&!identity.data?.staffId&&<p className="text-sm text-muted-foreground">尚未绑定执行人员档案，可查看已获授权的任务。</p>}
     {identity.isError&&<div role="alert">{getErrorMessage(identity.error,'当前登录身份读取失败，请重新登录或重试')} <Button variant="outline" disabled={identity.isFetching} onClick={()=>void identity.refetch()}>{identity.isFetching?'正在读取…':'重新读取身份'}</Button></div>}
   </>}
   {discardDialog}
   {(!review&&(identity.isPending||identity.isFetching)||identityReady&&query.isLoading)&&<p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden="true"/>正在加载…</p>}
   {query.isError&&<div role="alert">{getErrorMessage(query.error,'读取失败')} <Button variant="outline" disabled={query.isFetching} onClick={()=>void query.refetch()}>{query.isFetching?'正在加载…':'重新加载'}</Button></div>}
   {unavailableTask&&!info&&<p role="alert" className="rounded border p-3 text-sm">链接指定的任务已失效或不属于本人，当前显示本人可查看的任务。请选择需要办理的任务。</p>}
   {!id&&<>
     <section aria-label="搜索我的任务" className="space-y-3">
       <label className="block space-y-1.5">
         <span className="block text-xs text-muted-foreground">销售合同</span>
         <Input aria-label="搜索销售合同" placeholder="输入合同编号搜索" value={contract} onChange={e=>setContract(e.target.value)}/>
       </label>
       <label className="block space-y-1.5">
         <span className="block text-xs text-muted-foreground">服务地址</span>
         <Input aria-label="搜索服务地址" placeholder="输入服务地址关键字搜索" value={address} onChange={e=>setAddress(e.target.value)}/>
       </label>
       {(contract||address)&&<div className="flex justify-end"><Button variant="ghost" size="sm" className="text-primary" onClick={()=>{setContract('');setAddress('');}}>清空搜索</Button></div>}
     </section>
     <div className="delivery-work-filters">
       <label className="block min-w-0 space-y-1">
         <span className="block text-xs text-muted-foreground">任务类型</span>
         <select aria-label="任务类型" className="h-9 w-full rounded-lg border bg-background px-2 text-sm" value={filterType} onChange={e=>{const type=e.target.value as TaskType|'';setFilterType(type);setProgress('');}}>
           <option value="">全部</option>
           {groups.map(([type,label])=><option key={type} value={type}>{label}</option>)}
         </select>
       </label>
       <label className="block min-w-0 space-y-1">
         <span className="block text-xs text-muted-foreground">任务状态</span>
         <select aria-label="任务状态" className="h-9 w-full rounded-lg border bg-background px-2 text-sm disabled:cursor-not-allowed disabled:opacity-60" disabled={!filterType} value={progress} onChange={e=>setProgress(e.target.value)}>
           <option value="">{filterType?'全部':'请先选任务类型'}</option>
           {filterType&&mobileTaskProgress(filterType).map(v=><option key={v}>{v}</option>)}
         </select>
       </label>
       <Button variant="outline" className="bg-background" onClick={()=>{setDraft({keyword,project});setExpanded(true);}}><SlidersHorizontal/>筛选</Button>
     </div>
     {activeFilters.length>0&&<div className="flex items-center justify-between gap-2 text-sm">
       <span>{activeFilters.join(' · ')}</span>
       <Button className="shrink-0 text-primary" variant="ghost" onClick={reset}>清空筛选</Button>
     </div>}
     <Dialog open={expanded} onOpenChange={setExpanded}>
       <DialogContent className="delivery-dialog">
         <DialogHeader><DialogTitle>筛选工单</DialogTitle></DialogHeader>
         <form className="space-y-4" onSubmit={e=>{e.preventDefault();setKeyword(draft.keyword.trim());setProject(draft.project.trim());setExpanded(false);}}>
           {(['keyword','project'] as const).map((key,i)=>{
             const label=['工单编号','项目名称'][i];
             return <label className="block space-y-2" key={key}><span>{label}</span>
               <Input aria-label={label} placeholder={'请输入'+label} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}/>
             </label>;
           })}
           <div className="grid grid-cols-2 gap-3"><Button type="button" variant="outline" onClick={reset}>重置</Button><Button type="submit">确定</Button></div>
         </form>
       </DialogContent>
     </Dialog>
     {identityReady&&!query.isLoading&&!query.isError&&list.length===0&&<p className="py-8 text-center text-sm text-muted-foreground">{review?'当前评审角色暂无适用的样例任务':'暂无分配给你的任务。可以刷新列表核对最新分工。'}</p>}
     {identityReady&&!query.isLoading&&!query.isError&&list.length>0&&<Tabs defaultValue="construction" className="gap-3">
       <TabsList aria-label="节点进度" className="grid w-full grid-cols-3">{NODE_TABS.map(tab=><TabsTrigger key={tab.value} value={tab.value}>{tab.label}<span aria-label={`${tab.label}工单 ${itemsByNode[tab.value].length} 条`} className="inline-flex min-w-5 items-center justify-center rounded-full bg-slate-200 px-1.5 text-[11px] font-semibold leading-5 text-slate-700">{itemsByNode[tab.value].length}</span></TabsTrigger>)}</TabsList>
       {NODE_TABS.map(tab=>{const nodeList=itemsByNode[tab.value],nodeVisible=nodeList.slice(0,listLimit);return <TabsContent key={tab.value} value={tab.value} className="mt-3 space-y-3">
         {filtered.length===0&&<p className="py-8 text-center text-sm text-muted-foreground">没有匹配的工单，请调整或清空筛选条件</p>}
         {filtered.length>0&&nodeList.length===0&&<p className="py-8 text-center text-sm text-muted-foreground">暂无{tab.label}工单</p>}
         {nodeVisible.map(w=>{const nodeStatus=w.nodeStatuses?.find(status=>status.node===tab.value);return <article className="relative space-y-2" key={w.id}>
       <Link to={workLink(w.id)} aria-label={'查看工单 '+w.ticketNo} className="absolute inset-0 z-10 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"/>
       {summary(w)}
       {w.contractNo&&<p className="text-xs text-muted-foreground">销售合同：{w.contractNo}</p>}
       <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2">
         <span className="text-xs text-muted-foreground">{tab.label}节点状态</span>
         <span className={'rounded-full px-2.5 py-1 text-xs font-medium '+nodeStatusTone(nodeStatus?.statusCode)}>{nodeStatus?.statusLabel??'暂无节点状态'}</span>
       </div>
       {w.tasks.length>0&&<ul className="space-y-2 border-y py-3 text-sm">{w.tasks.map(t=><li key={t.id} className="flex items-center justify-between gap-2">
         <span>{t.label}</span><span className={t.complete?'text-emerald-700':'text-primary'}>{t.progress||(t.complete?'已完成':'—')}</span>
       </li>)}</ul>}
       {w.tasks.length===0&&w.viewOnly&&<p className="text-sm text-muted-foreground">组内可见：仅可查看工单信息，办理面板仅对任务经办人开放</p>}
       {w.tasks.length===0&&!w.viewOnly&&manages&&<p className="text-sm text-muted-foreground">非本人工单，可查看工单信息。</p>}
       <div className={'relative z-20 grid gap-3 pt-1 '+(w.viewOnly?'grid-cols-1':'grid-cols-2')}>
         <Button variant="outline" asChild><Link to={workLink(w.id,true)}>查看详情</Link></Button>
         {!w.viewOnly&&<Button asChild><Link to={workLink(w.id)}>查看任务</Link></Button>}
       </div>
     </article>;})}
         {nodeList.length>nodeVisible.length&&<Button variant="outline" className="w-full" disabled={query.isFetching} onClick={()=>setListLimit(n=>n+LIST_PAGE_SIZE)}>加载更多（已显示 {nodeVisible.length} / {nodeList.length}）</Button>}
       </TabsContent>;})}
     </Tabs>}
   </>}
   {work&&<>{!info&&selected?.label.startsWith('协助调试')?<AssistWorkHoursPanel ticketId={work.id}/>:<>{info?<>{work.info&&!work.info.externalRestricted&&work.detail?<>
     <Tabs value={detailTab} onValueChange={value=>setDetailTab(value as 'info'|'execution'|'operations')} className="gap-3">
       <TabsList aria-label="工单详情" className="h-auto w-full justify-start gap-4 overflow-x-auto rounded-none border-b bg-transparent p-0">
         {([['info','工单信息'],['execution','工单轨迹与进度'],['operations','操作日志']] as const).map(([value,label])=><TabsTrigger key={value} value={value} className="h-11 flex-none rounded-none border-0 border-b-2 border-transparent bg-transparent px-1 text-muted-foreground shadow-none data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none">{label}</TabsTrigger>)}
       </TabsList>
       <TabsContent value="info"><WorkInfoDetails work={work} showRecords={false} allowProjectAction/></TabsContent>
       <TabsContent value="execution"><TicketTimeline ticket={work.detail} view="execution"/></TabsContent>
       <TabsContent value="operations"><TicketTimeline ticket={work.detail} view="operations"/></TabsContent>
     </Tabs>
   </>:<WorkInfoDetails work={work} showRecords={false} allowProjectAction/>}<Button asChild className="w-full"><Link to={workLink(work.id)}>查看任务</Link></Button></>:<>
     <section className="work-summary space-y-1">
       {summary(work)}
       {work.tasks.length===0&&work.viewOnly&&<p className="text-sm text-muted-foreground">组内可见：仅可查看工单信息，办理面板仅对任务经办人开放</p>}
       {work.tasks.length===0&&!work.viewOnly&&manages&&<p className="text-sm text-muted-foreground">非本人工单：仅可查看工单信息，执行面板仅对任务经办人开放。</p>}
       {work.tasks.length>0&&<details key={work.id}><summary className="flex cursor-pointer items-center justify-between border-t text-sm text-primary">查看详情与交底资料<ChevronDown size={16}/></summary>
         <WorkInfoDetails work={work} compact showRecords={false}/>
       </details>}
     </section>
     {showProviderActions&&<nav aria-label="可办理操作" className="flex flex-wrap items-start gap-2">
       {canReviewConstruction&&<Button variant="outline" asChild><Link to={'/delivery/construction-review/'+work.id}>施工审核</Link></Button>}
       {canReviewExternalDebugging&&<Button variant="outline" asChild><Link to={'/delivery/debugging-review/'+work.id}>外部调试审核</Link></Button>}
       {canTransferConstruction&&<Button variant="outline" onClick={()=>requestLeave(()=>setDispatch('construction'))}>施工派单</Button>}
       {canTransferDebugging&&<Button variant="outline" onClick={()=>requestLeave(()=>setDispatch('debugging'))}>调试派单</Button>}
      </nav>}
     {dispatch&&<MobileProviderDispatchDialog key={work.id+dispatch} ticketId={work.id} kind={dispatch} onClose={()=>setDispatch(null)} refresh={async()=>{
       await Promise.all([
         cache.invalidateQueries({queryKey:['my-work']}),
         cache.invalidateQueries({queryKey:['delivery-fields',work.id]}),
         cache.invalidateQueries({queryKey:['debugging-execution',work.id]}),
         cache.invalidateQueries({queryKey:['ticket',work.id]}),
       ]);
     }}/>}
     {canExecuteDebugging&&!debuggingPanelShown&&<DebuggingExecutionPanel key={work.id} onGuardChange={setGuard} ticketId={work.id} readOnly={!!work.viewOnly} reviewSceneId={work.sceneId??review?.sceneId} externalDebug={!!work.info?.debugExternal} autoSave/>}
     {roles.length>1&&<Tabs value={groups.find(([group])=>belongs(selected?.id??'',group))?.[0]||''} onValueChange={group=>requestLeave(()=>setTask((work.tasks.find(t=>belongs(t.id,group)&&!t.complete)??work.tasks.find(t=>belongs(t.id,group)))?.id||''))}><TabsList aria-label="本工单本人负责的任务" className="flex h-auto flex-wrap gap-1">{roles.map(([group,label])=><TabsTrigger key={group} value={group}>{label}</TabsTrigger>)}</TabsList></Tabs>}{belongs(selected?.id??'','construction')&&work.tasks.filter(t=>belongs(t.id,'construction')).length>1&&<nav className="flex flex-wrap gap-2" aria-label="本人施工环节">{work.tasks.filter(t=>belongs(t.id,'construction')).map(t=><Button key={t.id} size="sm" variant={selected?.id===t.id?'default':'outline'} onClick={()=>t.id!==selected?.id&&requestLeave(()=>setTask(t.id))}>{t.label}</Button>)}</nav>}{['briefing','signature'].includes(selected?.id??'')&&<BriefingPanel key={selected?.id} purpose={selected?.id==='signature'?'signature':'briefing'} ticketId={work.id} reviewSceneId={work.sceneId??review?.sceneId} reviewRole={review?.role}/>} {selected?.id==='construction'&&<ConstructionExecutionPanel key={work.id} onGuardChange={setGuard} ticket={work.context} reviewSceneId={work.sceneId??review?.sceneId} reviewGps={review?.gps} autoSave/>} {selected?.id==='acceptance'&&<AcceptanceExecutionPanel key={work.id} onGuardChange={setGuard} ticketId={work.id} managerView={!!review} readOnly={!!review}/>} {selected?.id==='debugging'&&selected.label.startsWith('协助调试')?<AssistWorkHoursPanel ticketId={work.id}/>:selected?.id==='debugging'&&<DebuggingExecutionPanel key={work.id} onGuardChange={setGuard} ticketId={work.id} reviewSceneId={work.sceneId??review?.sceneId} autoSave/>}</>}{selected?.id!=='construction'&&<WorkSubmissionRecords info={work.info}/>}</>}</>}</main>;}


