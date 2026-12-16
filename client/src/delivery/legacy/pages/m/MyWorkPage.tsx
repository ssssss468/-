import './mobile.css';
import {ChevronLeft, ChevronDown, Clock3, MapPin, SlidersHorizontal} from 'lucide-react';
import type { ExecutionGuard } from '../ticket-detail/useExecutionGuard';
import { toast } from 'sonner';
import {Tabs,TabsList,TabsTrigger} from '@client/src/components/ui/tabs';
import WorkInfoDetails from './components/WorkInfoDetails';
import type {MobileWorkInfo} from '@shared/delivery-source/mobile-work-info';
import {mobileTaskProgress} from '@shared/delivery-source/mobile-task-progress';
import {Dialog,DialogContent,DialogHeader,DialogTitle} from '@client/src/delivery/legacy/components/ui/dialog';
import AcceptanceExecutionPanel from './components/AcceptanceExecutionPanel';
import {useState} from 'react';import {Link,useNavigate,useParams,useSearchParams} from 'react-router-dom';import {useQuery} from '@tanstack/react-query';import {axiosForBackend as http} from '@lark-apaas/client-toolkit/utils/getAxiosForBackend';import type {TicketDetail} from '@shared/delivery-source/api.interface';import {Button} from '@client/src/delivery/legacy/components/ui/button';import {Input} from '@client/src/delivery/legacy/components/ui/input';import BriefingPanel from './components/BriefingPanel';import ConstructionExecutionPanel from '../ticket-detail/ConstructionExecutionPanel';import DebuggingExecutionPanel from './components/DebuggingExecutionPanel';import DebuggingAssistPanel from './components/DebuggingAssistPanel';import {getErrorMessage} from '@client/src/delivery/legacy/utils/api-error';
interface Work{ sceneLabel?:string;sceneId?:string;id:string;ticketNo:string;projectName:string|null;serviceAddress:string|null;createdAt:string;tasks:{id:string;label:string;complete?:boolean;progress?:string;skipped?:boolean}[];context:TicketDetail;info?:MobileWorkInfo; }
const visibleWork=(work:Work):Work=>({...work,tasks:work.tasks.filter(task=>!task.skipped)});
type TaskType='construction'|'debugging'|'acceptance';
const groups=[['construction','施工任务'],['debugging','调试任务'],['acceptance','验收任务']];
const belongs=(id:string,group:string)=>group==='construction'?['signature','construction'].includes(id):id===group;
export interface ReviewPreview {sceneId:string;role:'worker'|'trainer';gps:string;}
export default function MyWorkPage({review:baseReview}:{review?:ReviewPreview}={}){
 const [guard,setGuard]=useState<ExecutionGuard>();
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
 const [params]=useSearchParams(),[category,setCategory]=useState(params.get('category')||'construction'),[expanded,setExpanded]=useState(false); const {id:pathId}=useParams(),id=baseReview?params.get('work')||undefined:pathId,[keyword,setKeyword]=useState(''),[project,setProject]=useState(''),[address,setAddress]=useState(''),[task,setTask]=useState(params.get('task')==='briefing'&&baseReview?.role==='worker'?'signature':params.get('task')||''),[filterType,setFilterType]=useState<TaskType|''>(''),[progress,setProgress]=useState('');const review=baseReview;const query=useQuery({queryKey:['my-work',id,review?.sceneId,review?.role],queryFn:async()=>{if(review){const items=(await http.get<Work[]>('/api/delivery-migrated/review-scenes/mobile-work?role='+review.role)).data;if(id){const found=items.find(item=>item.id===id);if(!found)throw Error('该工单不属于当前评审角色');return found;}return items;}return (await http.get<Work|Work[]>('/api/delivery-migrated/mobile-work'+(id?'/'+id:''))).data;},retry:false,refetchOnWindowFocus:'always',refetchOnMount:'always',refetchInterval:id?10000:false});const info=params.get('view')==='info';const list=Array.isArray(query.data)?query.data.map(visibleWork).filter(w=>w.tasks.length):[],work=!query.isError&&query.data&&!Array.isArray(query.data)?visibleWork(query.data):null,selected=work?.tasks.find(t=>t.id===task)??work?.tasks.find(t=>!t.complete)??work?.tasks[0];const workLink=(workId?:string,info=false)=>{if(!review)return workId?'/delivery/m/work/'+workId+'?category='+category+(info?'&view=info':''):'/delivery/m?category='+category;const q=new URLSearchParams({scene:review.sceneId,role:review.role,gps:review.gps,category});if(workId)q.set('work',workId);if(info)q.set('view','info');return '/delivery/m/review?'+q.toString();};const filtered=list.filter(w=>w.ticketNo.includes(keyword)&&(w.projectName??'').includes(project)&&(w.serviceAddress??'').includes(address)&&(!filterType&&!progress||w.tasks.some(t=>(!filterType||belongs(t.id,filterType))&&(!progress||(t.progress||(t.complete?'已完成':'—'))===progress))));
 const [draft,setDraft]=useState({keyword:'',project:'',address:''});
 const taskTypeLabel=groups.find(([type])=>type===filterType)?.[1]||'';
 const activeFilters=[keyword,project,address,filterType?`任务类型 ${taskTypeLabel}`:'',progress].filter(Boolean);
 function reset(){setKeyword('');setProject('');setAddress('');setFilterType('');setProgress('');setExpanded(false);}
 const roles=groups.filter(([group])=>work?.tasks.some(t=>belongs(t.id,group)));
 const summary=(w:Work)=><>
   <h2 className="text-base font-semibold">{w.projectName||'未关联项目'}</h2>
   <p className="text-xs text-muted-foreground">{w.ticketNo}{review&&w.sceneLabel&&` · ${w.sceneLabel}`}</p>
   <p className="flex items-start gap-1 text-sm text-muted-foreground"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden/>{w.serviceAddress||'未填写地址'}</p>
   {w.info?.plannedConstructionStart&&<p className="flex items-start gap-1 text-sm text-muted-foreground"><Clock3 className="mt-0.5 size-4 shrink-0" aria-hidden/>计划施工 {new Date(w.info.plannedConstructionStart).toLocaleString('zh-CN',{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})}</p>}
 </>;
 return <main className="delivery-mobile work-page mx-auto min-h-screen max-w-xl space-y-3">
   <header className="flex items-center justify-between gap-2">
     {id&&<Link onClick={e=>{if(guard){e.preventDefault();requestLeave(()=>navigate(workLink()));}}} to={workLink()} className="inline-flex min-h-11 items-center text-sm text-primary"><ChevronLeft size={18}/>返回我的工单</Link>}
     <h1 className={id?'text-base font-semibold':'text-xl font-semibold'}>{id?(info?'工单详情':'我的任务'):'我的工单'}</h1>
     {!id&&!query.isLoading&&!query.isError&&<span role="status" className="text-sm text-muted-foreground">共 {filtered.length} 条</span>}
   </header>
   {review&&<p className="text-xs text-muted-foreground">管理员评审 · PC测试工单</p>}
   {discardDialog}
   {query.isLoading&&<p role="status">正在读取…</p>}
   {query.isError&&<div role="alert">{getErrorMessage(query.error,'读取失败')} <Button variant="outline" disabled={query.isFetching} onClick={()=>void query.refetch()}>重新加载</Button></div>}
   {!id&&<>
     <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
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
       <Button variant="outline" className="h-9 bg-background" onClick={()=>{setDraft({keyword,project,address});setExpanded(true);}}><SlidersHorizontal/>筛选</Button>
     </div>
     {activeFilters.length>0&&<div className="flex items-center justify-between gap-2 text-sm">
       <span>{[keyword&&'编号 '+keyword,project&&'项目 '+project,address&&'地址 '+address,filterType&&`任务类型 ${taskTypeLabel}`,progress].filter(Boolean).join(' · ')}</span>
       <Button className="shrink-0 text-primary" variant="ghost" onClick={reset}>清空筛选</Button>
     </div>}
     <Dialog open={expanded} onOpenChange={setExpanded}>
       <DialogContent className="delivery-dialog">
         <DialogHeader><DialogTitle>筛选工单</DialogTitle></DialogHeader>
         <form className="space-y-4" onSubmit={e=>{e.preventDefault();setKeyword(draft.keyword.trim());setProject(draft.project.trim());setAddress(draft.address.trim());setExpanded(false);}}>
           {(['keyword','project','address'] as const).map((key,i)=>{
             const label=['工单编号','项目名称','服务地址'][i];
             return <label className="block space-y-2" key={key}><span>{label}</span>
               <Input aria-label={label} placeholder={'请输入'+label} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}/>
             </label>;
           })}
           <div className="grid grid-cols-2 gap-3"><Button type="button" variant="outline" onClick={reset}>重置</Button><Button type="submit">确定</Button></div>
         </form>
       </DialogContent>
     </Dialog>
     {!query.isLoading&&!query.isError&&filtered.length===0&&<p className="py-8 text-center text-sm text-muted-foreground">{activeFilters.length?'没有匹配的工单，请调整筛选条件':'暂无分配给你的任务'}</p>}
     {filtered.map(w=><article className="space-y-2" key={w.id}>
       {summary(w)}
       <ul className="space-y-2 border-y py-3 text-sm">{w.tasks.map(t=><li key={t.id} className="flex items-center justify-between gap-2">
         <span>{t.label}</span><span className={t.complete?'text-emerald-700':'text-primary'}>{t.progress||(t.complete?'已完成':'—')}</span>
       </li>)}</ul>
       <div className="grid grid-cols-2 gap-3 pt-1">
         <Button variant="outline" asChild><Link to={workLink(w.id,true)}>查看详情</Link></Button>
         <Button asChild><Link to={workLink(w.id)}>查看任务</Link></Button>
       </div>
     </article>)}
   </>}
   {work&&<>{info?<><WorkInfoDetails work={work}/><Button asChild className="w-full"><Link to={workLink(work.id)}>查看任务</Link></Button></>:<>
     <section className="work-summary space-y-1">
       {summary(work)}
       <details key={work.id}><summary className="flex cursor-pointer items-center justify-between border-t text-sm text-primary">查看详情与交底资料<ChevronDown size={16}/></summary>
         <WorkInfoDetails work={work} compact/>
       </details>
     </section>
     {roles.length>1&&<Tabs value={groups.find(([group])=>belongs(selected?.id??'',group))?.[0]||''} onValueChange={group=>requestLeave(()=>setTask((work.tasks.find(t=>belongs(t.id,group)&&!t.complete)??work.tasks.find(t=>belongs(t.id,group)))?.id||''))}><TabsList aria-label="本工单本人负责的任务" className="flex h-auto flex-wrap gap-1">{roles.map(([group,label])=><TabsTrigger key={group} value={group}>{label}</TabsTrigger>)}</TabsList></Tabs>}{belongs(selected?.id??'','construction')&&work.tasks.filter(t=>belongs(t.id,'construction')).length>1&&<nav className="flex flex-wrap gap-2" aria-label="本人施工环节">{work.tasks.filter(t=>belongs(t.id,'construction')).map(t=><Button key={t.id} size="sm" variant={selected?.id===t.id?'default':'outline'} onClick={()=>t.id!==selected?.id&&requestLeave(()=>setTask(t.id))}>{t.label}</Button>)}</nav>}{['briefing','signature'].includes(selected?.id??'')&&<BriefingPanel key={selected?.id} purpose={selected?.id==='signature'?'signature':'briefing'} ticketId={work.id} reviewSceneId={work.sceneId??review?.sceneId} reviewRole={review?.role}/>} {selected?.id==='construction'&&<ConstructionExecutionPanel key={work.id} onGuardChange={setGuard} ticket={work.context} reviewSceneId={work.sceneId??review?.sceneId} reviewGps={review?.gps}/>} {!review&&(selected?.id==='construction'||selected?.id==='debugging')&&<DebuggingAssistPanel ticketId={work.id} transferBlocked={!!guard}/>}{selected?.id==='acceptance'&&<AcceptanceExecutionPanel ticketId={work.id} managerView={!!review} readOnly={!!review}/>} {selected?.id==='debugging'&&<DebuggingExecutionPanel key={work.id} onGuardChange={setGuard} ticketId={work.id} reviewSceneId={work.sceneId??review?.sceneId}/>}</>}</>}</main>;}


