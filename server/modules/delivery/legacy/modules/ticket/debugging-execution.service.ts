import { deviceGroups } from '@shared/delivery-source/device-channels';
import { employeeStaffId, staffForEmployee } from '../../../../employee-auth/employee-actor';
import { getAssistWork, saveAssistWork } from './assist-work-hours';
import { normalizeDebugMode } from '@shared/delivery-source/debug-mode';
import { assistBlockedReason } from '@shared/delivery-source/assist-eligibility';
import { appendArrival } from '@shared/delivery-source/arrival-time';
import {AcceptanceExecutionService} from './acceptance-execution.service';
import {DebuggingReviewNotificationsService} from './debugging-review-notifications.service';
import {DebugTaskNotificationService} from '../../../debug-task-notification.service';
import {Optional} from '@nestjs/common';
import {z} from 'zod';
import {DeliveryDirectoryService} from '../../../directory.service';
import {ProjectManagerNotificationService} from '../../../project-manager-notification.service';
import { deliveryFieldValuesSchema,contractDeliverySourceSchema,readDeliveryFieldValues } from '@shared/delivery-source/delivery-fields';
import { Injectable,Inject,BadRequestException,ForbiddenException,ConflictException,NotFoundException } from '@nestjs/common';
import { DRIZZLE_DATABASE,type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and,desc,eq,inArray,sql } from 'drizzle-orm';
import { createHash,randomBytes,randomUUID,timingSafeEqual } from 'node:crypto';
import { confirmationImagePattern,hoursInput,hoursRecord,makeupInput,visitPoints,pointTime,lockedVisits,type DebugVisit,type VisitPoint,type AssistHours,visitIdAt,type VisitSave,debuggingCommand,debuggingState,debuggingCustomerEvaluationSchema,type DebuggingCustomerEvaluation,DEBUGGING_TASKS,DEBUGGING_VALUE_FIELDS,debugTaskData,isParallelConstructionDebugging,debuggingOwnStatus,type DebuggingState,type DebuggingDraft,type DebuggingTask,type DebuggingDocument } from '@shared/delivery-source/debugging-execution';
import { type CustomerAcceptanceView, type CustomerSubmittedEvaluation } from '@shared/delivery-source/construction-execution';
import { applyDeviceTemplateView, captureDeviceTemplates, legacyDeviceFiles, pruneRemovedSubsystemDraft } from '@shared/delivery-source/debug-template-state';
import { device,serviceProject,staff,ticket,ticketExecRecord,ticketLog } from '../../database/schema';
import { TicketSupportService,type TicketRow } from './ticket-support.service';
import { DeliveryFieldsService } from './delivery-fields.service';
import {resolveCheckinAddress} from './amap-checkin-address';
import { buildTicketAudit, buildTransitionChanges } from '@shared/delivery-source/ticket-audit';
import {debuggingInspectionContext} from './debugging-inspection-context';
import {mobileWorkInfo,mobileWorkStaffIds} from './mobile-work.info';
import { DebugReadinessService } from '../../../debug-readiness.service';
import { debuggingDraftPreparation } from '@shared/delivery-source/debugging-execution';

import { debuggingSaveFields } from '@shared/delivery-source/debugging-save-fields';
import { debuggingReceiptBlockers, debuggingReceiptErrorText } from '@shared/delivery-source/task-submit-validation';
type SaveMetadata={fields?:VisitSave['fields'];summary:string;name?:string;requestId?:string;requestRevision:number;requestHash:string;confirmationFiles?:DebuggingState['draft']['files'][string];inspectionFiles?:DebuggingState['draft']['files'][string]};
const SNAPSHOT='调试执行快照';
const operatorInfoInput=z.object({revision:z.number().int().nonnegative(),value:z.string().trim().max(2000,'运营/使用方最多2000字')}).strict();
const DEBUG_PREPARATION_ACTIONS=new Set(['task','receipt','temporary']);
export const DEBUG_ACTION_LABELS={makeup:"登记调试补卡",assistHours:"登记协助工时",correctArrival:'更正调试到场时间',correctPunch:'修改调试打卡',appointment:'填写调试预约上门时间',depart:'调试出发打卡',sign:'调试到场打卡',checkout:'调试签退',return:'回程打卡（回到驻点）',save:'保存调试草稿',autosave:'自动保存调试草稿',temporary:'暂存签退',task:'保存调试阶段结果',receipt:'提交验收回单',review:'调试内部审核',customer:'客户提交评价'};
const DEBUG_MANAGER_NOTICES:Partial<Record<keyof typeof DEBUG_ACTION_LABELS,string>>={appointment:'调试负责人已预约上门时间。',depart:'调试负责人已出发打卡。',sign:'调试负责人已现场签到。',checkout:'调试负责人已签退。',temporary:'调试负责人暂存签退，调试路线继续推进。',task:'调试负责人已完成一个调试任务节点。',receipt:'调试回单已提交，等待客户评价或审核。',review:'调试审核已完成。',customer:'客户已提交调试评价。'};
@Injectable() export class DebuggingExecutionService {
 constructor(@Inject(DRIZZLE_DATABASE)private readonly db:PostgresJsDatabase,private readonly support:TicketSupportService,private readonly fields:DeliveryFieldsService,@Optional()private readonly managerNotifications?:ProjectManagerNotificationService,@Optional()private readonly directory?:DeliveryDirectoryService,@Optional()private readonly acceptance?:AcceptanceExecutionService,@Optional()private readonly reviews?:DebuggingReviewNotificationsService,@Optional()private readonly debugNotifications?:DebugTaskNotificationService,@Optional()private readonly readinessService?:DebugReadinessService){}
 async actor(userId:string){if(this.directory&&!employeeStaffId(userId))await this.directory.syncIdentity(userId);return (await this.db.select().from(staff).where(and(staffForEmployee(userId),eq(staff.status,'active'))).limit(1))[0]??null;}
 async assistWork(id:string,user:string,manager=false){const row=await this.support.getTicketOrThrow(id),actor=await this.actor(user);const staffId=manager?(readDeliveryFieldValues(row.deliveryFields).assistDebugStaffId||actor?.id||''):actor?.id??'';return getAssistWork(this.db,row,staffId,manager);}
 async submitAssistWork(id:string,input:unknown,user:string,manager=false){const row=await this.support.getTicketOrThrow(id),actor=await this.actor(user);const staffId=manager?(readDeliveryFieldValues(row.deliveryFields).assistDebugStaffId||actor?.id||''):actor?.id??'';if(!staffId)throw new ForbiddenException('尚未绑定协助调试人员');await saveAssistWork(this.db,id,staffId,user,input,()=>this.support.nextExecRecordNo(),manager);return this.assistWork(id,user,manager);}
 async state(id:string):Promise<DebuggingState>{const rows=await this.db.select({payload:ticketExecRecord.executionPayload}).from(ticketExecRecord).where(and(eq(ticketExecRecord.ticketId,id),eq(ticketExecRecord.procedureName,SNAPSHOT))).orderBy(desc(ticketExecRecord.happenedAt),desc(ticketExecRecord.id)).limit(1);return debuggingState.parse((rows[0]?.payload as Record<string,unknown>|undefined)?.debugging??{});}
 async ensureCustomerToken(id:string,userId?:string):Promise<string|null>{
  const row=await this.support.getTicketOrThrow(id);
  if(row.ticketType!=='delivery')return null;
  const current=await this.state(id);
  if(current.customerToken)return current.customerToken;
  let token=randomBytes(24).toString('hex');
  const recordNo=await this.support.nextExecRecordNo();
  await this.db.transaction(async tx=>{
   if(typeof tx.execute==='function')await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${id}))::text AS locked`);
   let latest=current;
   if(typeof tx.select==='function'){
    const rows=await tx.select({payload:ticketExecRecord.executionPayload}).from(ticketExecRecord).where(and(eq(ticketExecRecord.ticketId,id),eq(ticketExecRecord.procedureName,SNAPSHOT))).orderBy(desc(ticketExecRecord.happenedAt),desc(ticketExecRecord.id)).limit(1);
    latest=debuggingState.parse((rows[0]?.payload as Record<string,unknown>|undefined)?.debugging??{});
    if(latest.customerToken){token=latest.customerToken;return;}
   }
   latest.customerToken=token;
   await tx.insert(ticketExecRecord).values({ticketId:id,recordNo,recordType:'procedure',deliveryNode:'debugging',procedureName:SNAPSHOT,actionName:'生成调试客户评价二维码',happenedAt:new Date(Math.max(Date.now(),(row.updatedAt?.getTime?.()??0)+1)),executionPayload:{debugging:latest,preparation:debuggingDraftPreparation(latest)},...(userId?{createdBy:userId}:{})});
  });
  const latestState=await this.state(id);
  return latestState.customerToken??token;
 }
 private async saves(id:string):Promise<VisitSave[]>{
  const rows=await this.db.select({id:ticketExecRecord.id,at:ticketExecRecord.happenedAt,user:ticketExecRecord.createdBy,payload:ticketExecRecord.executionPayload})
   .from(ticketExecRecord).where(and(eq(ticketExecRecord.ticketId,id),eq(ticketExecRecord.procedureName,SNAPSHOT),eq(ticketExecRecord.actionName,DEBUG_ACTION_LABELS.save)))
   .orderBy(ticketExecRecord.happenedAt,ticketExecRecord.id);
  return rows.flatMap(row=>{
   const payload=row.payload as {debugging?:unknown;save?:SaveMetadata};
   const snapshot=debuggingState.parse(payload.debugging),index=snapshot.visits.length-1;
   if(payload.save?.confirmationFiles?.length)snapshot.draft.files.constructionConfirmation=payload.save.confirmationFiles;
   if(payload.save?.inspectionFiles?.length)snapshot.draft.files.constructionInspection=payload.save.inspectionFiles;
   return [{savedByUserId:row.user??'',requestHash:payload.save?.requestHash,id:row.id,visitId:index<0?'preparation':visitIdAt(snapshot,index),at:row.at.toISOString(),savedBy:payload.save?.name||row.user||snapshot.visits[index]?.userId||'',appointmentAt:snapshot.appointmentAt,
    fields:payload.save?.fields,summary:payload.save?.summary??'',draft:snapshot.draft,done:snapshot.done,requestId:payload.save?.requestId,requestRevision:payload.save?.requestRevision}];
  });
 }
 async get(id:string,userId:string,manager=false):Promise<DebuggingDocument>{const row=await this.support.getTicketOrThrow(id);if(row.ticketType!=='delivery')throw new BadRequestException('仅交付工单支持调试执行');const fields=await this.fields.get(id);fields.debugMode=normalizeDebugMode(fields.debugMode);const actor=await this.actor(userId),assigned=fields.values.debugStaffId||(row.currentNode==='debugging'?row.handlerStaffId:null);const parallelConstruction=isParallelConstructionDebugging(row.currentNode,row.needConstruction,fields.debugMode);const assignedActor=!!actor&&actor.id===assigned;
 // 协助调试服务商仅可查看执行工单（canEdit 仍只属于调试服务商本人）。
 const assistant=!!actor&&!!fields.values.assistDebugStaffId&&actor.id===fields.values.assistDebugStaffId;
 if(!manager&&!assignedActor&&!assistant)throw new ForbiddenException('仅本工单调试人员可查看和办理调试任务');
 const constructionStaffId=fields.values.constructionStaffId;
 const constructionActor=constructionStaffId?(await this.db.select({staffType:staff.staffType}).from(staff).where(eq(staff.id,constructionStaffId)).limit(1))[0]:null;
 const inspectionContext=debuggingInspectionContext({
  needConstruction:fields.needConstruction,
  constructionStaffType:constructionActor?.staffType,
  constructionChecklistUrl:fields.values.constructionChecklistUrl,
 });
 const [state,saves]=await Promise.all([this.state(id),this.saves(id)]);
 state.draft=pruneRemovedSubsystemDraft(state.draft,fields.values.subsystemIds);
 const canEdit=(assignedActor||manager)&&!state.receiptAt&&!['closed','cancelled'].includes(row.status);
 if(state.returnPunch&&!state.visits.some(visit=>visit.returned?.at===state.returnPunch?.at)){
  let index=state.visits.length===1?0:-1;
  if(state.visits.length>1){
   const [record]=await this.db.select({legacyReturn:ticketExecRecord.executionPayload}).from(ticketExecRecord)
    .where(and(eq(ticketExecRecord.ticketId,id),eq(ticketExecRecord.procedureName,SNAPSHOT),eq(ticketExecRecord.actionName,DEBUG_ACTION_LABELS.return),sql`${ticketExecRecord.executionPayload}->'debugging'->'returnPunch'->>'at' = ${state.returnPunch.at}`))
    .orderBy(ticketExecRecord.happenedAt,ticketExecRecord.id).limit(1);
   const historical=debuggingState.safeParse((record?.legacyReturn as {debugging?:unknown})?.debugging);
   if(historical.success&&historical.data.returnPunch?.at===state.returnPunch.at){
    const last=historical.data.visits.length-1;
    if(last>=0 && historical.data.visits[last].at===state.visits[last]?.at)index=last;
   }
  }
  if(index>=0)state.visits[index].returned??=state.returnPunch;
 }
 this.normalizeInspectionNotes(state.draft.values,inspectionContext.checklistStatus!=='not_applicable');
 const templateChanges=applyDeviceTemplateView(fields,state);
 const assistHours=manager||assistant ? await this.readHours(id,manager?undefined:actor!.id) : undefined;
 const readiness=await this.readinessService?.inspect(row);
 const debuggingStatus=debuggingOwnStatus({state,readiness,currentNode:row.currentNode,status:row.status});
 return {templateChanges,readiness,debuggingStatus,assistHours,assistHoursStaffId:assistant?actor!.id:undefined,makeupStaffId:assignedActor?actor!.id:undefined,saves,ticketId:id,revision:row.deliveryRevision??0,status:row.currentNode==='acceptance'?'completed':parallelConstruction&&!state.receiptAt?(fields.values.subsystemIds.length?'pending_debugging':'pending_subsystem'):readiness&&!readiness.protected?readiness.status:row.status,currentNode:row.currentNode,state,canEdit,parallelConstruction,inspectionContext,fields:manager?fields:{ticketId:id,revision:fields.revision,contractId:null,contractNo:null,projectId:fields.projectId,projectName:fields.projectName,projectAddress:fields.projectAddress,projectManagerName:null,erpOrderNo:null,needConstruction:null,debugMode:fields.debugMode,surveyTicketNo:null,materialRows:[],surveyAttachments:fields.surveyAttachments.map(({name,url})=>({name,url})),source:contractDeliverySourceSchema.parse({acceptanceRequirement:fields.source.acceptanceRequirement}),values:deliveryFieldValuesSchema.parse({debugStaffId:fields.values.debugStaffId,subsystemIds:fields.values.subsystemIds,subsystemCounts:fields.values.subsystemCounts,operatorInfo:fields.values.operatorInfo}),subsystems:fields.subsystems.map(s=>({...s,contractId:''})),missingFields:[],providerStaffNames:{constructionStaffName:null,debugStaffName:null,assistDebugStaffName:null,constructionTeamName:null,constructionContactPhone:null,debugTeamName:null,debugContactPhone:null,debugExternal:false},constructionTransferState:{canTransfer:false,reason:'请通过工单信息办理施工转派'}}};}
 /** 当前调试服务商填写工单运营方；独立于调试草稿与正式执行门槛，普通整单编辑不得覆盖。 */
 async saveOperatorInfo(id:string,input:unknown,userId:string,manager=false){
  const parsed=operatorInfoInput.safeParse(input);
  if(!parsed.success)throw new BadRequestException(parsed.error.issues[0]?.message??'运营/使用方格式不正确');
  const cmd=parsed.data,row=await this.support.getTicketOrThrow(id),actor=await this.actor(userId);
  if(row.ticketType!=='delivery')throw new BadRequestException('当前工单不在调试环节');
  const current=readDeliveryFieldValues(row.deliveryFields),assigned=current.debugStaffId||(row.currentNode==='debugging'?row.handlerStaffId:null);
  if(!manager&&(!actor||!assigned||actor.id!==assigned))throw new ForbiddenException('仅本工单调试服务商可填写运营/使用方');
  if(['cancelled','closed'].includes(row.status))throw new BadRequestException('当前调试资料仅可查看');
  const executionState=await this.state(id);
  if(executionState.receiptAt)throw new BadRequestException('调试资料已提交，运营/使用方仅可查看');
  const value=cmd.value,previous=current.operatorInfo??'';
  await this.db.transaction(async tx=>{
   const updated=await tx.update(ticket).set({deliveryFields:{...current,operatorInfo:value},deliveryRevision:cmd.revision+1,updatedAt:new Date(),updatedBy:userId}).where(and(eq(ticket.id,id),sql`COALESCE(${ticket.deliveryRevision},0)=${cmd.revision}`)).returning({id:ticket.id});
   if(!updated.length)throw new ConflictException('工单已被其他人修改，请刷新后重试');
   await tx.insert(ticketLog).values({ticketId:id,operator:userId,action:'debugging_operator_info',content:buildTicketAudit('保存运营/使用方',[{field:'运营/使用方',before:previous?previous.slice(0,1000):'未填写',after:value?value.slice(0,1000):'未填写'}])});
  });
  return this.get(id,userId,manager);
 }
 private async requireDeviceEditor(id:string,userId:string,manager=false){
  const row=await this.support.getTicketOrThrow(id),actor=await this.actor(userId),fields=await this.fields.get(id);
  const assigned=fields.values.debugStaffId||(row.currentNode==='debugging'?row.handlerStaffId:null);
  if(!manager&&(!actor||actor.id!==assigned))throw new ForbiddenException('仅本工单调试人员可办理项目设备');
  if(!row.projectId)throw new BadRequestException('当前工单尚未关联项目');
  if(!['debugging','construction'].includes(row.currentNode??''))throw new BadRequestException('当前节点不可办理项目设备');
  if(['completed','closed','cancelled'].includes(row.status))throw new BadRequestException('工单已结束，项目设备仅可查看');
  return {row,actor};
 }
 async projectDevices(id:string,userId:string,manager=false){
  const {row}=await this.requireDeviceEditor(id,userId,manager);
  const project=await this.db.select({name:serviceProject.name}).from(serviceProject).where(eq(serviceProject.id,row.projectId!)).limit(1);
  const rows=await this.db.select().from(device).where(eq(device.projectId,row.projectId!)).orderBy(desc(device.createdAt)).limit(200);
  return rows.map(item=>({id:item.id,sn:item.sn,name:item.name,model:item.model??null,projectId:item.projectId??null,projectName:project[0]?.name??null,contractId:item.contractId??null,status:item.status,warrantyStart:item.warrantyStart??null,warrantyEnd:item.warrantyEnd??null,warrantyState:item.warrantyState??null,maintenanceEnd:item.maintenanceEnd??null,lastRepairAt:item.lastRepairAt?.toISOString()??null,installedAt:item.installedAt??null,partsBom:item.partsBom??null,createdAt:item.createdAt.toISOString()}));
 }
 async bindProjectDevice(id:string,input:unknown,userId:string,manager=false){
  const {row,actor}=await this.requireDeviceEditor(id,userId,manager);
  const body=z.object({sn:z.string().trim().min(1).max(200)}).strict().safeParse(input);
  if(!body.success)throw new BadRequestException('请输入设备产品唯一编码');
  let item=(await this.db.select().from(device).where(eq(device.sn,body.data.sn)).limit(1))[0];
  if(!item){
   const created=await this.db.insert(device).values({sn:body.data.sn,name:body.data.sn,projectId:row.projectId}).onConflictDoNothing().returning();
   item=created[0]??(await this.db.select().from(device).where(eq(device.sn,body.data.sn)).limit(1))[0];
   if(!item)throw new BadRequestException('设备录入失败，请重试');
   if(item.projectId===row.projectId)await this.support.writeLog(id,'debugging_device_bind',`绑定项目设备：${item.name}（${item.sn}）`,userId);
  }
  if(item.projectId===row.projectId)return this.projectDevices(id,userId,manager);
  if(item.projectId)throw new ConflictException('该设备已绑定其他项目，无法重复绑定');
  await this.db.update(device).set({projectId:row.projectId,updatedAt:new Date(),updatedBy:userId}).where(eq(device.id,item.id));
  await this.support.writeLog(id,'debugging_device_bind',`绑定项目设备：${item.name}（${item.sn}）`,userId);
  return this.projectDevices(id,userId,manager);
 }
 async unbindProjectDevice(id:string,deviceId:string,userId:string,manager=false){
  const {row}=await this.requireDeviceEditor(id,userId,manager);
  const item=(await this.db.select().from(device).where(eq(device.id,deviceId)).limit(1))[0];
  if(!item||item.projectId!==row.projectId)throw new NotFoundException('项目设备不存在');
  await this.db.update(device).set({projectId:null,updatedAt:new Date(),updatedBy:userId}).where(eq(device.id,deviceId));
  await this.support.writeLog(id,'debugging_device_unbind',`解绑项目设备：${item.name}（${item.sn}）`,userId);
  return this.projectDevices(id,userId,manager);
 }
 private async readHours(id:string,staffId?:string):Promise<AssistHours[]>{
  const rows=await this.db.select({hoursPayload:sql<unknown>`${ticketExecRecord.executionPayload}->'assistHours'`}).from(ticketExecRecord)
   .where(and(eq(ticketExecRecord.ticketId,id),eq(ticketExecRecord.procedureName,SNAPSHOT),eq(ticketExecRecord.actionName,DEBUG_ACTION_LABELS.assistHours),staffId?eq(ticketExecRecord.staffId,staffId):undefined))
   .orderBy(ticketExecRecord.happenedAt,ticketExecRecord.id);
  return rows.map(row=>hoursRecord.parse(row.hoursPayload));
 }
 async visitRecord(id:string,kind:'makeup'|'assistHours',input:unknown,userId:string,manager=false){
  const parsed=(kind==='makeup'?makeupInput:hoursInput).safeParse(input);
  if(!parsed.success)throw new BadRequestException(kind==='makeup'?'请填写有效的补卡时间和原因':'请填写正数工时和说明');
  const cmd=parsed.data,row=await this.support.getTicketOrThrow(id),doc=await this.get(id,userId,manager);let actor=await this.actor(userId);
  if(!actor&&manager){const assignedId=doc.fields.values.debugStaffId||(row.currentNode==='debugging'?row.handlerStaffId:null);if(assignedId){const [person]=await this.db.select().from(staff).where(eq(staff.id,assignedId)).limit(1);actor=person??null;}}
  if(!actor || (!manager&&(kind==='makeup'?doc.makeupStaffId:doc.assistHoursStaffId)!==actor.id))throw new ForbiddenException('仅本单对应办理人可登记');
  const replay=(d:DebuggingDocument)=>{
   const entries=kind==='makeup'?d.state.visits.flatMap(v=>v.makeups??[]):d.assistHours??[];
   const prior=entries.find(r=>r.userId===userId&&r.requestId===cmd.requestId);
   if(!prior)return false;
   if(Object.entries(cmd).some(([k,v])=>prior[k as keyof typeof prior]!==v))throw new ConflictException('请求已使用，请刷新核对');
   return true;
  };
  if(replay(doc))return doc;
  if(doc.revision!==cmd.revision||doc.revision!==(row.deliveryRevision??0))throw new ConflictException('工单已更新，请刷新核对');
  const state=doc.state;
  if(doc.fields.debugMode!=='onsite'||row.currentNode!=='debugging'||state.receiptAt||!['pending_debugging','pending_subsystem','pending_accept','accepted','appointed','in_progress'].includes(row.status))throw new BadRequestException('当前节点只可查看');
  let index=state.visits.findIndex((_,i)=>visitIdAt(state,i)===cmd.visitId);
  const pending=state.pendingDeparture;
  if(index<0 && pending?.visitId===cmd.visitId && 'point' in cmd && cmd.point==='arrival'){
   if(pending.point.staffId!==actor.id)throw new ForbiddenException('只能补录本人到访');
   state.visits.push({id:cmd.visitId,departure:pending.point,departedAt:pending.point.at,arrivalSource:'manual',at:cmd.actualAt,longitude:null,latitude:null,address:'',staffId:actor.id,userId,outAt:null,outFile:null,signFile:null});
   index=state.visits.length-1;delete state.pendingDeparture;
  }
  if(index<0)throw new BadRequestException('本单没有对应的到访记录');
  if(index<lockedVisits(state))throw new BadRequestException('已提交的到访只可查看');
  const author={staffId:actor.id,userId,name:actor.name||userId,registeredAt:new Date().toISOString()};
  let hours:AssistHours|undefined;
  if('point' in cmd){
   const visit=state.visits[index];
   if(visit.staffId!==actor.id)throw new ForbiddenException('只能补录本人到访');
   const previous=visit.makeups?.filter(r=>r.point===cmd.point).at(-1);
   const missingArrival=cmd.point==='arrival'&&visit.arrivalSource==='manual';
   if(!previous&&!missingArrival&&pointTime(visit,cmd.point))throw new BadRequestException('该点已有原始打卡记录');
   if(cmd.point==='returned'&&!visit.outAt)throw new BadRequestException('请先补齐本次签退');
   this.checkVisitTime(state,index,cmd.point,cmd.actualAt);
   (visit.makeups??=[]).push({...cmd,...author,source:'manual',originalAt:null,previousAt:previous?.actualAt??null});
   if(cmd.point==='arrival')visit.at=cmd.actualAt;
   if(cmd.point==='checkout'){visit.outAt=cmd.actualAt;if(index===state.visits.length-1&&!state.pendingDeparture)state.departedAt=null;}
  }else hours={...cmd,...author};
  try{await this.persist(row,state,userId,actor.id,kind,{},undefined,hours);}
  catch(error){if(error instanceof ConflictException){const latest=await this.get(id,userId,manager);if(replay(latest))return latest;}throw error;}
  return this.get(id,userId,manager);
 }
 private checkVisitTime(state:DebuggingState,index:number,point:VisitPoint,at:string){
  const keys=Object.keys(visitPoints) as VisitPoint[], target=index*keys.length+keys.indexOf(point), timestamp=Date.parse(at);
  if(!Number.isFinite(timestamp))throw new BadRequestException('打卡时间格式不正确');
  if(timestamp>Date.now())throw new BadRequestException('打卡时间不能晚于当前时间');
  const points=state.visits.flatMap((visit:DebugVisit,visitIndex)=>keys.map(key=>({time:pointTime(visit,key),visitIndex,point:key})));
  if(state.pendingDeparture)points.push({time:state.pendingDeparture.point.at,visitIndex:state.visits.length,point:'departure'});
  const prior=points.find((entry,i)=>i<target&&entry.time&&Date.parse(entry.time)>timestamp);
  if(prior){
   if(index===prior.visitIndex&&point==='arrival'&&prior.point==='departure')throw new BadRequestException('到场时间不能早于本次出发打卡时间，请按到访顺序填写');
   throw new BadRequestException('打卡时间不能早于前一个打卡节点，请按到访顺序填写');
  }
  const later=points.find((entry,i)=>i>target&&entry.time&&Date.parse(entry.time)<timestamp);
  if(later)throw new BadRequestException('打卡时间不能晚于后一个打卡节点，请按到访顺序填写');
 }
 private normalizeInspectionNotes(values:Record<string,string>,constructionApplicable=true){
  if(values.equipmentConsistent!=='不一致')delete values.inconsistentNote;
  if(constructionApplicable&&!['非我司施工不合格','我司施工不合格'].includes(values.constructionResult))delete values.abnormalNote;
 }
 private applyDraftUpdate(doc:DebuggingDocument,state:DebuggingState,draft:DebuggingDraft){
  const groups=doc.fields.subsystems.flatMap(deviceGroups);
  const allowed=new Set([...Object.keys(DEBUGGING_VALUE_FIELDS),...groups.map(g=>g.valueKey).filter(Boolean),...doc.fields.values.subsystemIds.map(v=>'subsystem:'+v)]);
  if(Object.keys(draft.values).some(k=>!allowed.has(k)))throw new BadRequestException('调试字段与当前工单不符');
  if(JSON.stringify(draft.files.constructionInspection??[])!==JSON.stringify(state.draft.files.constructionInspection??[]))throw new BadRequestException('施工检查清单自动引用施工资料，不可上传或修改');
  const photos=draft.files.constructionConfirmation??[];
  if(photos.length){
   if(doc.inspectionContext?.checklistStatus==='not_applicable')throw new BadRequestException('当前工单无需施工确认表');
   const archived=[...(state.receiptConfirmations??[]).flatMap(item=>item.files)];
   const paths=new Set(archived.map(file=>file.filePath));
   const urls=new Set(archived.map(file=>file.url.split(/[?#]/)[0]));
   for(const photo of photos){
    this.file(doc.ticketId,photo.filePath);
    if(!confirmationImagePattern.test(photo.name)||!confirmationImagePattern.test(photo.filePath)||photo.filePath.split('/').length!==3)throw new BadRequestException('施工确认表仅支持图片');
    const url=photo.url.split(/[?#]/)[0];
    if(paths.has(photo.filePath)||urls.has(url))throw new BadRequestException('施工确认表图片重复，请上传本次新图片');
    paths.add(photo.filePath);urls.add(url);
   }
  }
  const fileKeys=new Set(['constructionConfirmation','constructionInspection','debugInspection','training','acceptance',...groups.flatMap(g=>g.photos.map(r=>r.fileKey))]);
  for(const [key,files] of legacyDeviceFiles(state.draft,doc.fields.subsystems,fileKeys)){
   if(JSON.stringify(draft.files[key]??[])!==JSON.stringify(files))throw new BadRequestException('旧模板附件须保留原记录，请刷新核对');
   fileKeys.add(key);
  }
  if(Object.keys(draft.files).some(k=>!fileKeys.has(k)))throw new BadRequestException('附件分类与当前子系统不符');
  for(const [key,files] of Object.entries(draft.files))if(key!=='constructionInspection')for(const f of files)this.file(doc.ticketId,f.filePath);
  if(doc.inspectionContext?.checklistStatus!=='not_applicable'&&draft.values.constructionResult==='我司施工不合格'&&!doc.inspectionContext?.constructionInternal)throw new BadRequestException('当前工单不可选择我司施工不合格');
  this.normalizeInspectionNotes(draft.values,doc.inspectionContext?.checklistStatus!=='not_applicable');
  state.done=state.done.filter(t=>debugTaskData(t,state.draft,doc.fields.source.acceptanceRequirement)===debugTaskData(t,draft,doc.fields.source.acceptanceRequirement));state.draft=draft;
 }
 private requireDebugPreparation(id:string,fields:DebuggingDocument['fields'],action:string){
  if(!DEBUG_PREPARATION_ACTIONS.has(action))return;
  const missing=[
   !fields.projectId?.trim()?'关联项目':'',
   !fields.values.subsystemIds.length?'关联子系统':'',
   !fields.values.operatorInfo?.trim()?'运营/使用方':'',
  ].filter(Boolean);
  if(missing.length)throw new BadRequestException('请先在 /delivery/associate/'+id+' 补齐'+missing.join('、')+'，再执行调试操作');
 }
 private async persist(row:TicketRow,state:DebuggingState,userId:string,staffId:string|null,action:keyof typeof DEBUG_ACTION_LABELS,patch:Partial<typeof ticket.$inferInsert>={},save?:SaveMetadata,hours?:AssistHours){
  const at=new Date(Math.max(Date.now(),row.updatedAt.getTime()+1)),revision=row.deliveryRevision??0,recordNo=await this.support.nextExecRecordNo();
  const acceptancePlan=patch.currentNode==='acceptance'&&patch.status==='pending_acceptance'?await this.acceptance?.plan(row.id):null;
  const managerNotice=DEBUG_MANAGER_NOTICES[action];
  await this.db.transaction(async tx=>{
   const updated=await tx.update(ticket).set({...patch,...(acceptancePlan?{handlerStaffId:acceptancePlan.staffId}:{}),deliveryRevision:revision+1,updatedAt:at,updatedBy:userId}).where(and(eq(ticket.id,row.id),sql`COALESCE(${ticket.deliveryRevision},0)=${revision}`)).returning({id:ticket.id});
   if(!updated.length)throw new ConflictException('工单资料已更新，请刷新后再办理');
   if(managerNotice)await this.managerNotifications?.progress(tx,{...row,deliveryRevision:revision+1},action,managerNotice,userId);
   await tx.insert(ticketExecRecord).values({ticketId:row.id,staffId,recordNo,recordType:action==='sign'?'checkin':(action==='checkout'||action==='temporary'||action==='return')?'checkout':'procedure',deliveryNode:'debugging',procedureName:SNAPSHOT,actionName:DEBUG_ACTION_LABELS[action],happenedAt:at,executionPayload:{debugging:state,...(!['task','receipt','review','customer'].includes(action)&&!state.done.length&&!state.receiptAt?{preExecution:true}:{}),...(debuggingDraftPreparation(state)?{preparation:true}:{}),...(save?{save}:{}),...(hours?{assistHours:hours}:{})},createdBy:userId});
   if(acceptancePlan)await this.acceptance!.enqueue(tx,row.id,acceptancePlan,userId);
   if(patch.status==='pending_internal_acceptance'||(action==='customer'&&row.currentNode==='debugging'&&!!state.receiptAt&&!!state.reviewRequired&&state.reviewResult!=='approved'))await this.reviews?.enqueue(tx,row,'submit');
   if(row.status==='pending_internal_acceptance'&&state.reviewResult==='returned'&&patch.status==='pending_debugging')await this.reviews?.enqueue(tx,row,'reject',state.reviewNote);
   const actionContent=DEBUG_ACTION_LABELS[action]+(action==='review'?'：'+state.reviewNote:'');
   const transition=buildTransitionChanges(row,patch,'delivery');
   if(action!=='autosave')await tx.insert(ticketLog).values({ticketId:row.id,action:'debugging_'+action,content:transition.length?buildTicketAudit(actionContent,transition):actionContent,operator:userId});
  });
  if(acceptancePlan)await this.acceptance!.notify(row.id);
  if(managerNotice)await this.managerNotifications?.deliver(row.id);
  if(this.reviews && !['correctArrival','correctPunch','makeup','assistHours','autosave'].includes(action))void this.reviews.flush().catch(()=>{});
 }
 async command(id:string,input:unknown,userId:string,manager=false,canReview=false){
  const parsed=debuggingCommand.safeParse(input);if(!parsed.success)throw new BadRequestException('调试资料格式不正确');const cmd=parsed.data,doc=await this.get(id,userId,manager),row=await this.support.getTicketOrThrow(id),state=debuggingState.parse(doc.state);let actor=await this.actor(userId);if(!actor&&manager){const assignedId=doc.fields.values.debugStaffId||(row.currentNode==='debugging'?row.handlerStaffId:null);if(assignedId){const [person]=await this.db.select().from(staff).where(eq(staff.id,assignedId)).limit(1);actor=person??null;}}
  if('draft' in cmd)cmd.draft=pruneRemovedSubsystemDraft(cmd.draft,doc.fields.values.subsystemIds);
  const requestHash=cmd.action==='save'?createHash('sha256').update(JSON.stringify([cmd.summary,cmd.draft,cmd.endVisit??false])).digest('hex'):'';
  const repeated=(result:DebuggingDocument)=>{
   if(cmd.action!=='save'||!cmd.requestId||!result.canEdit)return false;
   const prior=result.saves?.find(save=>save.requestId===cmd.requestId&&save.savedByUserId===userId);
   if(!prior)return false;
   if(prior.requestRevision!==cmd.revision||prior.requestHash!==requestHash)throw new ConflictException('此次暂存请求已使用，请刷新后重试');
   return true;
  };
  if(repeated(doc))return doc;
  if(doc.revision!==cmd.revision||(row.deliveryRevision??0)!==doc.revision){
   if(cmd.action==='save'&&cmd.requestId){const latest=await this.get(id,userId,manager);if(repeated(latest))return latest;}
   throw new ConflictException('工单资料已更新，请刷新');
  }
  if(cmd.action==='qr'){
   if(state.customerToken)return doc;
   await this.ensureCustomerToken(id,userId);
   return this.get(id,userId,manager);
  }
  const active=state.visits.at(-1),now=new Date().toISOString();
  if(!state.deviceTemplates&&!doc.templateChanges?.length)state.deviceTemplates=captureDeviceTemplates(doc.fields.subsystems);
  const locate=async(point:{longitude:number;latitude:number})=>({source:'location' as const,longitude:point.longitude,latitude:point.latitude,address:await resolveCheckinAddress(point.longitude,point.latitude),at:now,staffId:actor!.id,userId});
  const correctExit=cmd.action==='correctPunch'&&(cmd.point==='checkout'||cmd.point==='returned');
  if(correctExit||cmd.action==='checkout'||cmd.action==='return'||cmd.action==='temporary'&&state.receiptAt){
   const assignedWorker=!!actor&&actor.id===(doc.fields.values.debugStaffId||(row.currentNode==='debugging'?row.handlerStaffId:null));
   if(!doc.canEdit&&!(state.receiptAt&&assignedWorker))throw new ForbiddenException('仅本工单调试人员可打卡');
   if(normalizeDebugMode(doc.fields.debugMode)!=='onsite'||['closed','cancelled'].includes(row.status))throw new BadRequestException('当前工单不可打卡');
   if(active?.closedBySave&&(cmd.action==='checkout'||cmd.action==='return'))throw new BadRequestException('暂存后请重新出发、到场签到，再填写本次签退和回到驻点时间');
   if(!active||state.pendingDeparture)throw new BadRequestException('当前行程不可回程或签退');
   if(cmd.action==='correctPunch'){
    if(cmd.visitIndex!==state.visits.length-1||pointTime(active,cmd.point)!==cmd.recordedAt)
     throw new ConflictException('打卡记录已更新，请刷新后重试');
    if(active.makeups?.some(entry=>entry.point===cmd.point))throw new BadRequestException('请通过补卡记录更正人工打卡时间');
    const original=cmd.point==='checkout'?active.checkout:active.returned;
    if((original?.staffId??active.staffId)!==actor!.id)throw new ForbiddenException('只能修改本人打卡记录');
    this.checkVisitTime(state,cmd.visitIndex,cmd.point,cmd.actualAt);
    const corrected={...original,at:new Date(cmd.actualAt).toISOString(),longitude:cmd.longitude,latitude:cmd.latitude,address:cmd.address,staffId:actor!.id,userId:original?.userId??userId};
    if(cmd.point==='checkout'){
     active.checkout=corrected;
     active.outAt=corrected.at;
    }else{
     if(state.returnPunch?.at===cmd.recordedAt)state.returnPunch=corrected;
     active.returned=corrected;
    }
   }else if(cmd.action==='return'){
    if(cmd.visitId && cmd.visitId!==visitIdAt(state,state.visits.length-1))throw new ConflictException('当前到访已更新，请刷新');
    if(pointTime(active,'returned') || (!active.id && state.receiptAt && state.returnPunch && !state.visits.some(v=>v.returned?.at===state.returnPunch?.at)))throw new BadRequestException('已完成回程打卡，请勿重复提交');
    active.returned=await locate(cmd);
   }else if(cmd.action==='checkout'){
    if(cmd.visitId && cmd.visitId!==visitIdAt(state,state.visits.length-1))throw new ConflictException('当前到访已更新，请刷新');
    if(pointTime(active,'checkout'))throw new BadRequestException('已完成签退，请通过修改更新记录');
    this.checkVisitTime(state,state.visits.length-1,'checkout',now);
    active.checkout=await locate(cmd);active.outAt=active.checkout.at;state.departedAt=null;
   }else{
    if(active.outAt||!active.id)throw new BadRequestException('当前到访不可签退');
    this.file(id,cmd.file.filePath);active.checkout=await locate(cmd);active.outAt=now;active.outFile=cmd.file;state.departedAt=null;
   }
   await this.persist(row,state,userId,actor!.id,cmd.action);return this.get(id,userId,manager);
  }
  if(['closed','cancelled'].includes(row.status))throw new BadRequestException('当前节点不可办理调试');
  if(cmd.action==='review'){
   if(!canReview)throw new ForbiddenException('仅具备调试审核权限的人员可审核本工单');if(!state.receiptAt||!state.reviewRequired||state.reviewResult==='approved')throw new BadRequestException('当前没有待审核的外派调试');
   if(!cmd.approve&&!cmd.note)throw new BadRequestException('请填写退回原因');
   const previousResult=state.reviewResult;
   state.reviewResult=cmd.approve?'approved':'returned';state.reviewNote=cmd.note;
   state.reviewAt=new Date().toISOString();
   state.reviewHistory=[...state.reviewHistory,{changedAt:state.reviewAt,result:state.reviewResult,reason:cmd.note,previousResult}];
    if(!cmd.approve){state.receiptAt=null;state.customerAt=null;state.customerEvaluation=null;state.done=state.done.filter(task=>task!=='acceptance');}
   const reviewPatch=row.currentNode!=='debugging'?{}:cmd.approve?await this.next(doc):{status:'pending_debugging'};
   await this.persist(row,state,userId,actor?.id??null,'review',reviewPatch);return this.get(id,userId,true);
  }
  if(['closed','cancelled'].includes(row.status))throw new BadRequestException('工单已结束，调试资料仅可查看');
  if(state.receiptAt)throw new BadRequestException('调试资料已提交，当前只可查看');
  if(!doc.canEdit)throw new ForbiddenException('仅本工单调试执行人员可填写');
  if(normalizeDebugMode(doc.fields.debugMode)!=='onsite')throw new BadRequestException('当前工单无需调试或调试要求不正确');
  if(cmd.action==='autosave'){
   this.applyDraftUpdate(doc,state,cmd.draft);
   await this.persist(row,state,userId,actor!.id,'autosave');
   return this.get(id,userId,manager);
  }
  if(cmd.action==='correctArrival'){
   const visit = state.visits[cmd.visitIndex];
   if(normalizeDebugMode(doc.fields.debugMode) !== 'onsite' || !visit || visit.at !== cmd.recordedAt)
    throw new BadRequestException('调试签到记录不匹配，请刷新后重试');
   const submittedCount = state.submittedVisitCount ?? (state.reviewResult ? state.visits.length : 0);
   if(cmd.visitIndex < submittedCount)throw new BadRequestException('已提交的到场记录不可更正');
   if(visit.arrivalSource==='manual')throw new BadRequestException('请通过补卡记录更正人工到场时间');
   const history = appendArrival(visit.arrivalHistory, cmd, userId);
   if(history === visit.arrivalHistory)return doc;
   visit.arrivalHistory = history;
   await this.persist(row,state,userId,actor!.id,'correctArrival');
   return this.get(id,userId,manager);
  }
  if(cmd.action==='correctPunch'){
   if(normalizeDebugMode(doc.fields.debugMode)!=='onsite')throw new BadRequestException('当前工单无需现场调试');
   const visit=state.visits[cmd.visitIndex];
   const current=cmd.point==='departure'
    ? (state.pendingDeparture?.point && cmd.visitIndex===state.visits.length ? state.pendingDeparture.point : visit?.departure ?? (visit?.departedAt ? {at:visit.departedAt,longitude:visit.longitude,latitude:visit.latitude,address:visit.address,staffId:visit.staffId,userId:visit.userId} : null))
    : visit ? {at:pointTime(visit,'arrival') ?? visit.at,longitude:visit.longitude,latitude:visit.latitude,address:visit.address,staffId:visit.staffId,userId:visit.userId} : null;
   if(!current||current.at!==cmd.recordedAt)throw new BadRequestException('打卡记录已更新，请刷新后重试');
   if(current.staffId!==actor!.id)throw new ForbiddenException('只能修改本人打卡记录');
   const point={source:'location' as const,at:new Date(cmd.actualAt).toISOString(),longitude:cmd.longitude,latitude:cmd.latitude,address:cmd.address,staffId:current.staffId,userId:current.userId};
   if(cmd.point==='departure'&&state.pendingDeparture&&cmd.visitIndex===state.visits.length){
    state.pendingDeparture.point=point;state.departedAt=point.at;
   }else if(cmd.point==='departure'&&visit){
    visit.departure=point;visit.departedAt=point.at;
   }else if(visit){
    visit.arrivalHistory=appendArrival(visit.arrivalHistory,{action:'correctArrival',revision:cmd.revision,visitIndex:cmd.visitIndex,recordedAt:cmd.recordedAt,arrivalAt:point.at},userId);
    visit.at=point.at;visit.longitude=point.longitude;visit.latitude=point.latitude;visit.address=point.address;
   }
   await this.persist(row,state,userId,actor!.id,'correctPunch');
   return this.get(id,userId,manager);
  }
  if(cmd.action==='appointment'){
   if(Number.isFinite(Date.parse(cmd.appointmentAt))===false)throw new BadRequestException('预约上门时间格式不正确');
   if(state.receiptAt)throw new BadRequestException('调试资料已提交，当前只可查看');
   state.appointmentAt=new Date(cmd.appointmentAt).toISOString();
   await this.persist(row,state,userId,actor?.id??null,'appointment');return this.get(id,userId,manager);
  }
  if(cmd.action==='depart'){if(active&&!active.outAt)throw new BadRequestException('本次已到场打卡');if(state.departedAt)throw new BadRequestException('已出发打卡，请勿重复提交');state.pendingDeparture={visitId:randomUUID(),point:await locate(cmd)};state.departedAt=now;}
  else if(cmd.action==='sign'){
   if(active&&!active.outAt)throw new BadRequestException('已签到，请勿重复签到');
   if(doc.fields.debugMode==='none')throw new BadRequestException('当前工单无需调试或调试要求不正确');
   if(!state.pendingDeparture)throw new BadRequestException('请先完成出发打卡，再到场打卡');
   if(cmd.file)this.file(id,cmd.file.filePath);const address=await resolveCheckinAddress(cmd.longitude,cmd.latitude);state.visits.push({arrivalSource:'location',id:state.pendingDeparture.visitId,departure:state.pendingDeparture.point,departedAt:state.departedAt,at:now,longitude:cmd.longitude,latitude:cmd.latitude,address,staffId:actor!.id,userId,outAt:null,outFile:null,signFile:cmd.file??null});delete state.pendingDeparture;
  }  else if(cmd.action==='receipt'){
   if(state.submittedVisitCount!==undefined&&state.submittedVisitCount>state.visits.length)throw new BadRequestException('已提交到访记录不可修改，请刷新后重试');
   const receiptBlockers=debuggingReceiptBlockers(doc,state.draft);
   if(receiptBlockers.length)throw new BadRequestException(debuggingReceiptErrorText(receiptBlockers));
   state.done=[...new Set([...state.done,...DEBUGGING_TASKS.filter(([task])=>task!=='acceptance').map(([task])=>task)])];
   state.deviceTemplates=captureDeviceTemplates(doc.fields.subsystems);state.submittedVisitCount=state.visits.length;state.receiptAt=now;state.customerToken??=randomBytes(24).toString('hex');
   // 内部/外派身份取现有人员档案，不由执行人选择或自行改变审核分支。
   if(['provider_engineer','provider_dispatcher','dealer_service'].includes(actor!.staffType))state.reviewRequired=true;
   else if(['internal_engineer','internal_service','grid_staff','construction_manager','hq_dispatcher'].includes(actor!.staffType))state.reviewRequired=false;
   else throw new BadRequestException('执行人员类型无法确定审核分支，请先维护人员档案');
  }else if(cmd.action==='temporary'){
   if(!active||active.outAt)throw new BadRequestException('请先调试签到，暂存签退后需再次签到');
   this.file(id,cmd.file.filePath);
   if(cmd.draft && JSON.stringify(cmd.draft)!==JSON.stringify(state.draft))throw new ConflictException('请先保存当前修改，再确认签退');
   active.checkout=await locate(cmd);active.outAt=now;active.outFile=cmd.file;state.departedAt=null;
  }else if(cmd.action==='save'){
   for(const files of Object.values(cmd.draft.files))for(const f of files)this.file(id,f.filePath);
   state.done=state.done.filter(t=>debugTaskData(t,state.draft,doc.fields.source.acceptanceRequirement)===debugTaskData(t,cmd.draft,doc.fields.source.acceptanceRequirement));state.draft=cmd.draft;
   if(cmd.endVisit){
    const activeVisit=state.visits.at(-1);
    if(!activeVisit||activeVisit.closedBySave||state.pendingDeparture||!pointTime(activeVisit,'checkout'))throw new BadRequestException('请先完成签退后再暂存');
    if(!activeVisit.outAt)activeVisit.outAt=now;
    activeVisit.closedBySave=true;
    state.departedAt=null;
   }
  }else{
   this.applyDraftUpdate(doc,state,cmd.draft);
   if(cmd.action==='task'){if(cmd.task==='acceptance')throw new BadRequestException('客户评价由客户扫码提交后自动完成，无需人工提交');if(cmd.task==='devices'){state.deviceTemplates=captureDeviceTemplates(doc.fields.subsystems);}state.done=[...new Set([...state.done,cmd.task])];if(state.submittedVisitCount!==undefined)state.submittedVisitCount=Math.min(state.submittedVisitCount,state.visits.length);}
  }
  if(cmd.action==='receipt'&&state.draft.files.constructionConfirmation?.length){
   state.receiptConfirmations=[...(state.receiptConfirmations??[]),{at:now,files:state.draft.files.constructionConfirmation}];
   delete state.draft.files.constructionConfirmation;
  }
  if(cmd.action==='save'){
   try{
    await this.persist(row,state,userId,actor!.id,'save',{}, {fields:debuggingSaveFields(doc,state.draft),summary:cmd.summary??'',name:actor!.name,inspectionFiles:doc.inspectionContext?.files,requestHash,requestId:cmd.requestId,requestRevision:cmd.revision});
   }catch(error){
    if(error instanceof ConflictException && cmd.requestId){
     const latest=await this.get(id,userId,manager);
     if(repeated(latest))return latest;
    }
    throw error;
   }
   return this.get(id,userId,manager);
  }
  let nextStatus:Partial<typeof ticket.$inferInsert>={status:cmd.action==='receipt'?'pending_customer_acceptance':doc.fields.values.subsystemIds.length?'pending_debugging':'pending_subsystem'};
  if(cmd.action==='receipt'){
   if(state.customerAt)state.done=[...new Set<DebuggingTask>([...state.done,'acceptance'])];
   if(row.currentNode==='debugging')nextStatus=state.reviewRequired?{status:'pending_internal_acceptance'}:state.customerAt?await this.next(doc):{status:'pending_customer_acceptance'};
  }
  const statusPatch=row.currentNode!=='debugging'||['depart','sign','temporary'].includes(cmd.action)?{}:nextStatus;
  await this.persist(row,state,userId,actor?.id??null,cmd.action,statusPatch);return this.get(id,userId,manager);
 }
 private file(id:string,path:string){if(!path.startsWith('debugging/'+id+'/'))throw new BadRequestException('附件必须上传到当前工单');}
 private async next(doc:DebuggingDocument):Promise<Partial<typeof ticket.$inferInsert>>{
  const requirement=doc.fields.source.acceptanceRequirement??'';
  if(['offline_ours','none'].includes(requirement)||await this.acceptance?.submitted(doc.ticketId))return {currentNode:'acceptance',status:'completed',closedAt:new Date()};
  return {currentNode:'acceptance',status:'pending_acceptance'};
 }
 async reviewInfo(id:string,user:string,roles?:string[]){
  if(!this.reviews)throw new ForbiddenException('调试审核未配置');
  await this.reviews.requireReviewer(user,id,roles);
  const row=await this.support.getTicketOrThrow(id),execution=await this.get(id,user,true);
  // 退回后状态已离开待审核；再次进入待审核即代表新一轮客户确认，旧的 reviewResult 不阻断复审（与 command 的审核分支条件一致）。
  return {ticket:{id:row.id,ticketNo:row.ticketNo,title:row.title,currentNode:row.currentNode,status:row.status},execution,revision:execution.revision,canReview:!!execution.state.receiptAt&&!!execution.state.reviewRequired&&execution.state.reviewResult!=='approved'};
 }
 async review(id:string,input:unknown,user:string,roles?:string[]){
  const parsed=z.object({revision:z.number().int().nonnegative(),approve:z.boolean(),reason:z.string().trim().max(4000).default('')}).strict().safeParse(input);
  if(!parsed.success)throw new BadRequestException('审核结果格式不正确');
  const body=parsed.data,info=await this.reviewInfo(id,user,roles);
  if(!info.canReview)throw new BadRequestException('当前没有待审核的调试资料');
  if(body.revision!==info.revision)throw new ConflictException('工单已更新，请刷新');
  if(!body.approve&&!body.reason)throw new BadRequestException('请填写不通过原因');
  await this.command(id,{action:'review',revision:body.revision,approve:body.approve,note:body.reason},user,true,true);
  return this.reviewInfo(id,user,roles);
 }
 /** 节点1/2 调试转派通知：工单修改调试服务商后由施工组/管理人员显式触发；复用调试任务通知通道，已通知过（sent/cancelled）的调试服务商可重复补发，排队/重试中的不重复排队。 */
 async reassignNotify(id:string,user:string,manager=false){
  const row=await this.support.getTicketOrThrow(id);if(row.ticketType!=='delivery')throw new BadRequestException('仅交付工单支持调试转派通知');
  const values=readDeliveryFieldValues(row.deliveryFields??{}),actor=await this.actor(user);
  const constructionStaffId=values.constructionStaffId||(row.currentNode==='construction'?row.handlerStaffId:null);
  if(!manager&&(!actor||!constructionStaffId||actor.id!==constructionStaffId))throw new ForbiddenException('仅施工组或管理人员可触发调试转派通知');
  if(!values.debugStaffId)throw new BadRequestException('工单尚未指定调试服务商，无法发送转派通知');
  if(!row.projectId||row.dispatchMode==='none'||!['construction','debugging'].includes(row.currentNode??'')||['pending_dispatch','pending_project','completed','closed','cancelled'].includes(row.status))throw new BadRequestException('当前工单无需发送调试转派通知');
  if(!this.debugNotifications)throw new ForbiddenException('调试任务通知未配置');
  const result=await this.debugNotifications.queueResend(id,user);
  const outcome={resent:'重新向调试服务商个人补发执行工单',queued:'向调试服务商个人推送执行工单',preparation:'调试准备未齐备，已改为补齐提醒',skipped:'该调试服务商的通知已在排队或重试中，不重复排队',ineligible:'当前无需向调试服务商推送执行工单'}[result];
  await this.support.writeLog(id,'debugging_reassign_notice',(manager?'管理人员':'施工组')+'触发调试转派通知，'+outcome,user);
  return {ticketId:id,debugStaffId:values.debugStaffId};
 }
 /** 节点5 协助调试服务商派单：凡能打开本工单调试执行页面的人均可指派（不做权限管控），回填工单 deliveryFields 并通知协助调试服务商个人。 */
 async assistInfo(id:string,user:string,manager=false){
  const row=await this.support.getTicketOrThrow(id);if(row.ticketType!=='delivery')throw new BadRequestException('仅交付工单支持协助调试派单');
  const values=readDeliveryFieldValues(row.deliveryFields??{}),actor=await this.actor(user);
  const constructionStaffId=values.constructionStaffId||(row.currentNode==='construction'?row.handlerStaffId:null);
  // 用户 2026-12-14 决定：协助派单不做权限管控，能打开本工单调试执行页面的人即可指派（查看限制仍在 get() 中）。
  const blockedReason=assistBlockedReason(row),canAssist=!blockedReason;
  // 转派通知未放开：与 reassignNotify() 的拒绝条件（!manager&&(!actor||!constructionStaffId||actor.id!==constructionStaffId)）保持一致。
  const canReassignNotify=!!manager||!!(actor&&constructionStaffId&&actor.id===constructionStaffId);
  const ids=[values.debugStaffId,values.assistDebugStaffId,constructionStaffId??''].filter(Boolean);
  const people=ids.length?await this.db.select({id:staff.id,name:staff.name}).from(staff).where(inArray(staff.id,ids)):[];
  const name=(staffId:string)=>people.find(p=>p.id===staffId)?.name??null;
  const optionRows=await this.db.select({id:staff.id,name:staff.name,phone:staff.phone}).from(staff).where(eq(staff.status,'active')).orderBy(staff.name);
  const options=optionRows.map(({id,name,phone})=>{const value=(phone??'').trim();return {id,name,...(/^[+\d][\d\s-]{4,}$/.test(value)?{phone:value}:{})};});
  return {ticketId:id,revision:row.deliveryRevision??0,canAssist,assistBlockedReason:blockedReason,canReassignNotify,debugStaffId:values.debugStaffId,debugStaffName:name(values.debugStaffId),assistDebugStaffId:values.assistDebugStaffId,assistDebugStaffName:name(values.assistDebugStaffId),options};
 }
 private assistEligible(row:TicketRow){
  return !assistBlockedReason(row);
 }
 async triggerAssistDispatch(id:string,input:unknown,user:string,manager=false){
  const body=z.object({revision:z.number().int().nonnegative(),requestId:z.string().uuid()}).strict().safeParse(input);
  if(!body.success)throw new BadRequestException('协助调试派单参数不正确');
  await this.assistInfo(id,user,manager);
  const row=await this.support.getTicketOrThrow(id);
  const reason=assistBlockedReason(row);if(reason)throw new BadRequestException(reason);
  if(!this.debugNotifications)throw new BadRequestException('协助调试通知未配置');
  const current=await this.debugNotifications.getAssistDispatch(id);
  if(current?.dispatch.requestId!==body.data.requestId){
   if(body.data.revision!==(row.deliveryRevision??0))throw new ConflictException('工单已更新，请刷新后重试');
   await this.db.transaction(async tx=>{
    const updated=await tx.update(ticket).set({deliveryRevision:body.data.revision+1,updatedAt:new Date(),updatedBy:user}).where(and(eq(ticket.id,id),sql`COALESCE(${ticket.deliveryRevision},0)=${body.data.revision}`)).returning({id:ticket.id});
    if(!updated.length)throw new ConflictException('工单已更新，请刷新后重试');
    await this.debugNotifications!.enqueueAssistDispatch(tx,id,user,body.data.requestId);
    await tx.insert(ticketLog).values({ticketId:id,operator:user,action:'debugging_assist_dispatch',content:'模拟施工管理系统触发协助调试群派单，尚未指定协助人'});
   });
  }
  await this.debugNotifications.deliver(id);
  const result=await this.debugNotifications.getAssistDispatch(id);
  return {requestId:body.data.requestId,state:result?.job.state??'pending'};
 }
 async assistDispatchInfo(id:string,requestId:string,user:string,manager=false){
  const info=await this.assistInfo(id,user,manager),row=await this.support.getTicketOrThrow(id);
  const current=await this.debugNotifications?.getAssistDispatch(id);
  const state=!current||current.dispatch.requestId!==requestId?'expired':current.job.state==='completed'?'completed':!this.assistEligible(row)||current.job.state==='cancelled'?'expired':'pending';
  const doc=await this.fields.get(id),ids=mobileWorkStaffIds(row,doc.values);
  const names=await this.support.loadStaffNames([...new Set(Object.values(ids).filter((value):value is string=>!!value))]);
  const expiredReason=state==='expired'?(info.assistBlockedReason||'此派单已失效，请从最新群卡进入办理。'):'';
  return {...info,state,expiredReason,assigneeName:state==='completed'?current?.dispatch.assigneeName:null,work:{ticketNo:row.ticketNo,createdAt:row.createdAt.toISOString(),projectName:doc.projectName,serviceAddress:doc.values.serviceAddress||row.serviceAddress||doc.projectAddress,context:{title:row.title,status:row.status,currentNode:row.currentNode},info:mobileWorkInfo(row,doc,names,{debugging:await this.state(id),canViewAcceptanceFiles:true})}};
 }
 async assist(id:string,input:unknown,user:string,manager=false){
  const parsed=z.object({revision:z.number().int().nonnegative(),staffId:z.string().trim().min(1,'请选择协助调试服务商').max(64),requestId:z.string().uuid().optional()}).strict().safeParse(input);
  if(!parsed.success)throw new BadRequestException(parsed.error.issues[0]?.message??'协助调试服务商参数不正确');
  await this.assistInfo(id,user,manager);
  const row=await this.support.getTicketOrThrow(id),revision=row.deliveryRevision??0;
  if(parsed.data.revision!==revision)throw new ConflictException('工单已更新，请刷新后重试');
  const reason=assistBlockedReason(row);if(reason)throw new BadRequestException(reason);
  const [person]=await this.db.select().from(staff).where(eq(staff.id,parsed.data.staffId));if(!person||person.status!=='active')throw new BadRequestException('请选择启用中的实际执行人员');
  if(!this.debugNotifications)throw new BadRequestException('协助调试通知未配置');
  const dispatch=parsed.data.requestId?await this.debugNotifications.getAssistDispatch(id):null;
  if(parsed.data.requestId&&(!dispatch||dispatch.dispatch.requestId!==parsed.data.requestId||['completed','cancelled'].includes(dispatch.job.state)))throw new ConflictException('派单已办理或失效，请打开最新群派单');
  const values=readDeliveryFieldValues(row.deliveryFields??{});values.assistDebugStaffId=person.id;
  await this.db.transaction(async tx=>{
   if(dispatch){
    const completed=await this.debugNotifications!.completeAssistDispatch(tx,dispatch,person.name);
    if(!completed.length)throw new ConflictException('派单状态已更新，请刷新后重试');
   }
   const updated=await tx.update(ticket).set({deliveryFields:values,deliveryRevision:revision+1,updatedAt:new Date(),updatedBy:user}).where(and(eq(ticket.id,id),sql`COALESCE(${ticket.deliveryRevision},0)=${revision}`)).returning({id:ticket.id});
   if(!updated.length)throw new ConflictException('工单已被其他人修改，请刷新后重试');
   await this.debugNotifications!.enqueueAssist(tx,id,person.id,user,revision+1);
   await tx.insert(ticketLog).values({ticketId:id,action:'debugging_assist_assign',operator:user,content:'指定协助调试服务商并触发通知：'+person.name});
  });
  await this.debugNotifications.deliver(id);
  return this.assistInfo(id,user,manager);
 }
 private async customerContext(id:string,token:string){
  const row=await this.support.getTicketOrThrow(id),state=await this.state(id);
  const a=Buffer.from(state.customerToken??''),b=Buffer.from(token);
  if(!a.length||a.length!==b.length||!timingSafeEqual(a,b))throw new ForbiddenException('验收链接无效或已失效');
  if(row.ticketType!=='delivery'||row.status==='cancelled')throw new NotFoundException('验收链接无效');
  return {row,state};
 }
 async submittedCustomerView(id:string,token:string):Promise<CustomerSubmittedEvaluation<DebuggingCustomerEvaluation>>{
  const {state}=await this.customerContext(id,token);
  if(!state.customerAt)return {submitted:false,view:null};
  return {submitted:true,view:await this.customerView(id,token)};
 }
 async customerView(id:string,token:string):Promise<CustomerAcceptanceView<DebuggingCustomerEvaluation>>{
  const {row,state}=await this.customerContext(id,token),fields=await this.fields.get(id);
  return {ticketNo:row.ticketNo,projectName:fields.contractName??fields.projectName,createdAt:row.createdAt?.toISOString()??null,resolvedAt:state.receiptAt??null,serviceAddress:fields.values.serviceAddress||null,parkingContact:fields.values.parkingContact||null,parkingContactPhone:fields.values.parkingContactPhone||null,receivedAt:state.customerAt,ready:true,includesAcceptance:false,evaluation:state.customerEvaluation};
 }
 async confirmCustomer(id:string,token:string,input?:unknown,submitter?:{userId?:string;submitterAccount?:string;submitterPhone?:string;submitterLoginProvider?:string}):Promise<CustomerAcceptanceView<DebuggingCustomerEvaluation>>{
  const {row,state}=await this.customerContext(id,token);
  if(state.customerAt)return this.customerView(id,token);
  const parsed=debuggingCustomerEvaluationSchema.safeParse({...(input&&typeof input==='object'?input:{}),submitterAccount:submitter?.submitterAccount??'',submitterPhone:submitter?.submitterPhone??'',submitterLoginProvider:submitter?.submitterLoginProvider??''});
  if(!parsed.success)throw new BadRequestException('客户评价内容格式不正确或超出长度要求');
  const fields=await this.fields.get(id);
  state.customerEvaluation=parsed.data;
  state.customerAt=new Date().toISOString();
  state.done=[...new Set<DebuggingTask>([...state.done,'acceptance'])];
  const canAdvance=row.currentNode==='debugging'&&row.status==='pending_customer_acceptance'&&!!state.receiptAt;
  const patch=canAdvance?state.reviewRequired?{status:'pending_internal_acceptance'}:await this.next({fields} as DebuggingDocument):{};
  await this.persist(row,state,submitter?.userId||row.createdBy||'customer',null,'customer',patch);
  return this.customerView(id,token);
 }
 async customer(id:string,token:string,userId?:string){
  return userId?this.confirmCustomer(id,token,undefined,{userId,submitterAccount:userId}):this.customerView(id,token);
 }
}
