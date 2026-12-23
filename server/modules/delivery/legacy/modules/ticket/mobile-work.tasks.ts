import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import {getTicketStatusLabel} from '@shared/delivery-source/api.interface';
import { isParallelConstructionDebugging } from '@shared/delivery-source/debugging-execution';
import { debuggingTaskProgress } from '@shared/delivery-source/mobile-task-progress';
import {readDeliveryFieldValues} from '@shared/delivery-source/delivery-fields';
import type {TicketRow} from './ticket-support.service';
import { assistBlockedReason } from '@shared/delivery-source/assist-eligibility';
import type { DeliveryNodeStatus } from '@shared/delivery-source/node-status';
export function mobileTasks(row:TicketRow,actor:string,assistComplete=false,nodeStatuses?:DeliveryNodeStatus[]){const v=readDeliveryFieldValues(row.deliveryFields??{}),debugMode=normalizeDebugMode(row.dispatchMode),tasks:{id:string;label:string;complete?:boolean;progress?:string;skipped?:boolean}[]=[];if(!actor||row.ticketType!=='delivery')return tasks;
 if(row.status==='pending_project'){
  if(v.assistDebugStaffId===actor&&!assistBlockedReason(row))tasks.push({id:'debugging',label:'协助调试任务',complete:assistComplete,progress:assistComplete?'已完成':'待完成'});
  return tasks;
 }
 const trainer=v.debugStaffId===actor,worker=(v.constructionStaffId||(row.currentNode==='construction'?row.handlerStaffId:null))===actor;
 // 项目交底已移到施工派单（PC端填写），H5 调试人员只看自己要完成的调试任务。
 const briefing=(row.constructionExecution as {briefing?:{submittedAt?:string|null;signature?:unknown}}|null)?.briefing;
 if(row.needConstruction&&worker){if(briefing?.submittedAt||briefing?.signature)tasks.push({id:'signature',label:'交底签字确认'});tasks.push({id:'construction',label:'施工任务'});}
 const debugTask=!!trainer||(row.currentNode==='debugging'&&!v.debugStaffId&&row.handlerStaffId===actor);
 if(debugMode==='onsite'&&debugTask)tasks.push({id:'debugging',label:'调试任务'});
 // 协助人从同一任务入口登记本人到访工时。
 if(debugMode==='onsite'&&!debugTask&&v.assistDebugStaffId===actor)tasks.push({id:'debugging',label:'协助调试任务（本人工时）'});

 const nodeLabel=(key:'construction'|'debugging'|'acceptance')=>nodeStatuses?.find(item=>item.node===key)?.statusLabel;
 const execution=row.constructionExecution as {briefing?:{signature?:unknown};completedAt?:string;submittedAt?:string;signIn?:unknown}|null;
 const debuggingLabel=nodeLabel('debugging'),constructionLabel=nodeLabel('construction'),acceptanceLabel=nodeLabel('acceptance');
 for(const t of tasks)t.complete=t.skipped?true:t.id==='briefing'||t.id==='signature'?!!execution?.briefing?.signature:t.id==='construction'?!!execution?.completedAt:t.id==='debugging'?(debuggingLabel?debuggingLabel==='已完成':row.currentNode==='acceptance'||['completed','closed'].includes(row.status)):['completed','closed'].includes(row.status);
 const constructionProgress=constructionLabel??(row.currentNode==='construction'?getTicketStatusLabel(row.status,'delivery','construction'):execution?.completedAt?'已完成':execution?.submittedAt?'待施工客户评价':execution?.signIn?'施工中':'');
 const parallelConstruction=isParallelConstructionDebugging(row.currentNode,row.needConstruction,debugMode);
 for(const t of tasks)t.progress=t.id==='acceptance'?acceptanceLabel??getTicketStatusLabel(row.status,'delivery','acceptance'):t.id==='debugging'?(debuggingLabel??debuggingTaskProgress(t.skipped||row.currentNode==='acceptance'?'completed':row.status,parallelConstruction)):constructionProgress;
 for(const task of tasks)if(task.label.startsWith('协助调试')){task.complete=assistComplete;task.progress=assistComplete?'已完成':'待完成';}
 return tasks;
}
