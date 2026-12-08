import {Input} from '@client/src/delivery/legacy/components/ui/input';
import {Button} from '@client/src/delivery/legacy/components/ui/button';
import {Label} from '@client/src/delivery/legacy/components/ui/label';
import {Select,SelectTrigger,SelectValue,SelectContent,SelectItem} from '@client/src/delivery/legacy/components/ui/select';
import {UserSelect} from '@client/src/delivery/legacy/components/business-ui/user-select';
import {DELIVERY_NODE_LABELS,getTicketStatusLabel,type TicketType,type DeliveryNode} from '@shared/delivery-source/api.interface';
import {TICKET_TYPE_STATUSES} from './format';
export interface TicketColumnFilters {ticketNo:string;projectName:string;projectManagerName:string;salesUserId:string;contractNo:string;currentNode:string;status:string;createdStart:string;createdEnd:string;}
export const emptyTicketFilters:TicketColumnFilters={ticketNo:'',projectName:'',projectManagerName:'',salesUserId:'',contractNo:'',currentNode:'all',status:'all',createdStart:'',createdEnd:''};
export default function TicketListFilters({value,onChange,onSearch,onReset,ticketType}:{value:TicketColumnFilters;onChange:(v:TicketColumnFilters)=>void;onSearch:()=>void;onReset:()=>void;ticketType:TicketType}){
 const allowed:Record<string,string[]>={construction:['pending_dispatch','pending_construction','in_progress','pending_customer_acceptance','completed'],debugging:['pending_subsystem','pending_debugging','pending_customer_acceptance','pending_internal_acceptance','completed'],acceptance:['pending_acceptance','completed']};
 const statuses=TICKET_TYPE_STATUSES[ticketType].filter(v=>ticketType!=='delivery'||value.currentNode==='all'||allowed[value.currentNode]?.includes(v));
 const update=(key:keyof TicketColumnFilters,v:string)=>onChange({...value,[key]:v});
 return <form className="mt-4 grid items-end gap-3 rounded-xl border bg-background p-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={e=>{e.preventDefault();onSearch();}}>
 {([['ticketNo','工单号'],['projectName','项目名称'],['projectManagerName','项目负责人']] as const).map(([key,label])=><div className="space-y-1.5" key={key}><Label htmlFor={'filter-'+key}>{label}</Label><Input id={'filter-'+key} value={value[key]} placeholder={'请输入'+label} onChange={e=>update(key,e.target.value)} maxLength={key==='projectName'?200:100}/></div>)}
 <div className="space-y-1.5"><Label>销售负责人</Label><UserSelect value={value.salesUserId||null} onChange={(v:string|null)=>update('salesUserId',v??'')} placeholder="选择销售负责人"/></div>
 <div className="space-y-1.5"><Label htmlFor="filter-contractNo">销售合同</Label><Input id="filter-contractNo" placeholder="请输入销售合同" value={value.contractNo} onChange={e=>update('contractNo',e.target.value)}/></div>
 <div className="space-y-1.5"><Label htmlFor="filter-node">当前节点</Label><Select disabled={ticketType!=='delivery'} value={value.currentNode} onValueChange={v=>onChange({...value,currentNode:v,status:'all'})}><SelectTrigger id="filter-node"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">全部节点</SelectItem>{Object.entries(DELIVERY_NODE_LABELS).map(([id,name])=><SelectItem key={id} value={id}>{name}</SelectItem>)}</SelectContent></Select></div>
 <div className="space-y-1.5"><Label htmlFor="filter-status">节点状态</Label><Select value={value.status} onValueChange={v=>update('status',v)}><SelectTrigger id="filter-status"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="all">全部状态</SelectItem>{statuses.map(status=><SelectItem key={status} value={status}>{getTicketStatusLabel(status,ticketType,value.currentNode==='all'?'construction':value.currentNode as DeliveryNode)}</SelectItem>)}</SelectContent></Select></div>
 <div className="space-y-1.5 sm:col-span-2 lg:col-span-1"><Label>创建时间</Label><div className="flex items-center gap-2"><Input type="date" aria-label="创建开始日期" value={value.createdStart} max={value.createdEnd||undefined} onChange={e=>update('createdStart',e.target.value)}/><span>至</span><Input type="date" aria-label="创建结束日期" value={value.createdEnd} min={value.createdStart||undefined} onChange={e=>update('createdEnd',e.target.value)}/></div></div>
 <div className="flex gap-2 sm:col-span-2 lg:col-span-4"><Button type="submit" variant="outline">查询</Button><Button type="button" variant="ghost" onClick={onReset}>重置</Button></div>
 </form>;
}
