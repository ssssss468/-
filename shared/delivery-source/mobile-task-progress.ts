import {getTicketStatusLabel,type TicketStatus} from './api.interface';
const statuses:Record<string,TicketStatus[]>={construction:['pending_dispatch','pending_construction','in_progress','pending_internal_acceptance','pending_customer_acceptance','completed'],debugging:['pending_debugging','in_progress','pending_customer_acceptance','completed'],acceptance:['pending_acceptance','completed']};
export const mobileTaskProgress=(category:string)=>(statuses[category]??[]).map(status=>getTicketStatusLabel(status,'delivery',category as 'construction'|'debugging'|'acceptance'));
export const debuggingTaskProgress=(status:string,_parallelConstruction?:boolean)=>{const label=getTicketStatusLabel(status,'delivery','debugging');return mobileTaskProgress('debugging').includes(label)?label:'待调试';};
