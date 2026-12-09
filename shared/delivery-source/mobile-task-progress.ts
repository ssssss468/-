import {getTicketStatusLabel,type TicketStatus} from './api.interface';
const statuses:Record<string,TicketStatus[]>={construction:['pending_dispatch','pending_construction','in_progress','pending_customer_acceptance','completed'],debugging:['pending_subsystem','pending_debugging','pending_customer_acceptance','pending_internal_acceptance','completed'],acceptance:['pending_acceptance','completed']};
export const mobileTaskProgress=(category:string)=>(statuses[category]??[]).map(status=>getTicketStatusLabel(status,'delivery',category as 'construction'|'debugging'|'acceptance'));
