import {getTicketStatusLabel} from '@shared/delivery-source/api.interface';
import {readDeliveryFieldValues} from '@shared/delivery-source/delivery-fields';
import type {TicketRow} from './ticket-support.service';
export function mobileTasks(row:TicketRow,actor:string){const v=readDeliveryFieldValues(row.deliveryFields??{}),tasks:{id:string;label:string;complete?:boolean;progress?:string;skipped?:boolean}[]=[];if(!actor||row.ticketType!=='delivery'||['pending_project','pending_dispatch'].includes(row.status)||!row.projectId)return tasks;
 const trainer=v.debugStaffId===actor,worker=(v.constructionStaffId||(row.currentNode==='construction'?row.handlerStaffId:null))===actor;
 if(row.needConstruction&&trainer)tasks.push({id:'briefing',label:'项目交底'});
 const briefing=(row.constructionExecution as {briefing?:{submittedAt?:string|null;signature?:unknown}}|null)?.briefing;
 if(row.needConstruction&&worker){if(briefing?.submittedAt||briefing?.signature)tasks.push({id:'signature',label:'交底签字确认'});tasks.push({id:'construction',label:'施工任务'});}
 const debugTask=!!trainer||(row.currentNode==='debugging'&&!v.debugStaffId&&row.handlerStaffId===actor);
 if(['onsite','remote'].includes(row.dispatchMode??'')&&debugTask)tasks.push({id:'debugging',label:'调试任务'});
 // 协助调试服务商只可查看执行工单（不可办理），通知卡片与办理入口同调试任务。
 if(['onsite','remote'].includes(row.dispatchMode??'')&&!debugTask&&v.assistDebugStaffId===actor)tasks.push({id:'debugging',label:'协助调试任务（查看）'});

 const execution=row.constructionExecution as {briefing?:{signature?:unknown};completedAt?:string;submittedAt?:string;signIn?:unknown}|null;for(const t of tasks)t.complete=t.skipped?true:t.id==='briefing'||t.id==='signature'?!!execution?.briefing?.signature:t.id==='construction'?!!execution?.completedAt:t.id==='debugging'?row.currentNode==='acceptance'||['completed','closed'].includes(row.status):['completed','closed'].includes(row.status);const constructionProgress=row.currentNode==='construction'?getTicketStatusLabel(row.status,'delivery','construction'):execution?.completedAt?'已完成':execution?.submittedAt?'待客户验收':execution?.signIn?'施工中':'';for(const t of tasks)t.progress=t.id==='acceptance'?getTicketStatusLabel(row.status,'delivery','acceptance'):t.id==='debugging'?getTicketStatusLabel(t.skipped||row.currentNode==='acceptance'?'completed':row.currentNode==='construction'?(v.subsystemIds.length?'pending_debugging':'pending_subsystem'):row.status,'delivery','debugging'):constructionProgress;return tasks;
}
