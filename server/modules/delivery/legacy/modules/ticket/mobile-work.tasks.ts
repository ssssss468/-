import {getTicketStatusLabel} from '@shared/delivery-source/api.interface';
import {readDeliveryFieldValues} from '@shared/delivery-source/delivery-fields';
import type {TicketRow} from './ticket-support.service';
export function mobileTasks(row:TicketRow,actor:string){const v=readDeliveryFieldValues(row.deliveryFields??{}),tasks:{id:string;label:string;complete?:boolean;progress?:string}[]=[];if(row.ticketType!=='delivery'||['pending_project','pending_dispatch'].includes(row.status)||!row.projectId)return tasks;
 const trainer=v.debugStaffId===actor,worker=(v.constructionStaffId||(row.currentNode==='construction'?row.handlerStaffId:null))===actor;
 if(row.needConstruction&&trainer)tasks.push({id:'briefing',label:'项目交底'});
 if(row.needConstruction&&worker&&!trainer)tasks.push({id:'signature',label:'交底签字确认'},{id:'construction',label:'施工任务'});
 if((trainer||(row.currentNode==='debugging'&&!v.debugStaffId&&row.handlerStaffId===actor))&&row.currentNode==='debugging')tasks.push({id:'debugging',label:'调试任务'});
 if(row.currentNode==='acceptance'&&row.handlerStaffId===actor)tasks.push({id:'acceptance',label:'验收任务',progress:getTicketStatusLabel(row.status,'delivery','acceptance')});
 const execution=row.constructionExecution as {briefing?:{signature?:unknown};completedAt?:string;submittedAt?:string;signIn?:unknown}|null;for(const t of tasks)t.complete=t.id==='briefing'||t.id==='signature'?!!execution?.briefing?.signature:t.id==='construction'?!!execution?.completedAt:['completed','closed'].includes(row.status);const constructionProgress=row.currentNode==='construction'?getTicketStatusLabel(row.status,'delivery','construction'):execution?.completedAt?'已完成':execution?.submittedAt?'待客户验收':execution?.signIn?'施工中':'';for(const t of tasks)t.progress=t.id==='acceptance'?getTicketStatusLabel(row.status,'delivery','acceptance'):t.id==='debugging'?getTicketStatusLabel(row.status,'delivery','debugging'):constructionProgress;return tasks;
}
