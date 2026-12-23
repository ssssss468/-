import { arrivalHistory, correctArrival } from './arrival-time';
import { z } from 'zod';
import type { DeliveryFieldDocument } from './delivery-fields';
export const DEBUGGING_EVALUATION_RATINGS = [
  ['serviceAttitudeRating', '服务态度'],
  ['serviceTimelinessRating', '服务及时'],
  ['technicalLevelRating', '技术水平'],
  ['clarityRating', '表达清晰'],
] as const;
export type DebuggingEvaluationRatingKey = (typeof DEBUGGING_EVALUATION_RATINGS)[number][0];
export const debuggingCustomerEvaluationSchema = z.object({
  submitterAccount: z.string().trim().max(255).default(''),
  submitterPhone: z.string().trim().max(50).default(''),
  submitterLoginProvider: z.string().trim().max(50).default(''),
  resolved: z.enum(['已解决', '未解决']).default('已解决'),
  serviceAttitudeRating: z.number().int().min(1).max(5).nullable().default(null),
  serviceTimelinessRating: z.number().int().min(1).max(5).nullable().default(null),
  technicalLevelRating: z.number().int().min(1).max(5).nullable().default(null),
  clarityRating: z.number().int().min(1).max(5).nullable().default(null),
  comment: z.string().trim().max(4000).default(''),
  signatureData: z.string().max(2000000).default(''),
});
export type DebuggingCustomerEvaluation = z.infer<typeof debuggingCustomerEvaluationSchema>;
export const DEBUGGING_STEPS = [['checkin','签到'],['service','调试服务'],['receipt','验收回单'],['checkout','签退']] as const;
export const DEBUGGING_TASKS = [['inspection','现场核查'],['training','客户培训'],['acceptance','客户评价']] as const;
export type DebuggingTask = (typeof DEBUGGING_TASKS)[number][0];
export function isParallelConstructionDebugging(currentNode:string|null|undefined,needConstruction:boolean|null|undefined,debugMode:string|null|undefined){return currentNode==='construction'&&!!needConstruction&&['onsite','remote'].includes(debugMode??'');}
type DebuggingStartState={draft?:{values?:Record<string,unknown>|null;files?:Record<string,unknown[]|null>|null}|null;done?:readonly unknown[]|null;appointmentAt?:string|null;departedAt?:string|null;pendingDeparture?:unknown;returnPunch?:unknown;visits?:readonly unknown[]|null;submittedVisitCount?:number|null;started?:boolean};
export function debuggingStarted(value:unknown):boolean{
 if(!value||typeof value!=='object')return false;
 const state=value as DebuggingStartState;
 if(state.started||state.appointmentAt||state.departedAt||state.pendingDeparture||state.returnPunch)return true;
 if((state.visits?.length??0)>0||(state.submittedVisitCount??0)>0)return true;
 if(state.done?.some(task=>task!=='acceptance'))return true;
 const draft=state.draft;
 if(!draft)return false;
 if(Object.values(draft.values??{}).some(value=>typeof value==='string'?value.trim()!=='':value!==null&&value!==undefined))return true;
 return Object.values(draft.files??{}).some(files=>Array.isArray(files)&&files.length>0);
}
export type DebuggingOwnStatus='pending_debugging'|'in_progress'|'pending_customer_acceptance'|'completed';
export function debuggingOwnStatus(input:{state:DebuggingStartState&{receiptAt?:string|null;customerAt?:string|null;reviewRequired?:boolean|null;reviewResult?:string|null};currentNode?:string|null;status?:string|null}):DebuggingOwnStatus{
 const {state,currentNode,status}=input;
 if(currentNode==='acceptance'||['completed','closed'].includes(status??''))return 'completed';
 if(state.receiptAt)return state.customerAt?'completed':'pending_customer_acceptance';
 if(debuggingStarted(state))return 'in_progress';
 return 'pending_debugging';
}
export const debugFile = z.object({name:z.string().min(1).max(255),url:z.url().refine(v=>/^https?:\/\//i.test(v)),filePath:z.string().min(1).max(2000)}).strict();
export const debuggingDraft = z.object({
  values:z.record(z.string().max(150),z.string().max(4000)).default({}),
  files:z.record(z.string().max(150),z.array(debugFile).max(100)).default({}),
}).strict();
export type DebuggingDraft=z.infer<typeof debuggingDraft>;
export const confirmationImagePattern = /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i;
export interface DebuggingInspectionContext {
  constructionInternal: boolean;
  checklistStatus: 'available' | 'missing' | 'legacy' | 'not_applicable' | 'unavailable';
  files: z.infer<typeof debugFile>[];
}
export function debuggingConstructionResults(context?: DebuggingInspectionContext): string[] {
  return context?.constructionInternal
    ? ['合格','非我司施工不合格','我司施工不合格']
    : ['合格','非我司施工不合格'];
}
export function debuggingSubsystemDescription(productType: string) {
  const parking = /停车收费|车场|出入口/.test(productType);
  return parking
    ? { label: '车场调试说明', placeholder: '请填写该车场整体调试情况' }
    : { label: '系统调试说明', placeholder: '请填写该系统整体调试情况' };
}
export function debugTaskData(task:DebuggingTask,draft:DebuggingDraft,acceptanceRequirement?:string|null):string {
 const skipAcceptance=task==='acceptance'&&acceptanceRequirement==='none';
 const keys=task==='inspection'?['equipmentConsistent',...(draft.values.equipmentConsistent==='不一致'?['inconsistentNote']:[]),'constructionResult',...(['非我司施工不合格','我司施工不合格'].includes(draft.values.constructionResult)?['abnormalNote']:[])]:task==='training'?['trainingStart','trainingEnd']:skipAcceptance?[]:['acceptanceNormal','acceptor','acceptanceAt','acceptanceResult','handoverNote','acceptanceMinutes'];
 const fileKeys=task==='inspection'?['constructionInspection','constructionConfirmation']:task==='training'?['training']:skipAcceptance?[]:task==='acceptance'?['acceptance']:[];
 return JSON.stringify({values:keys.sort().map(k=>[k,draft.values[k]??'']),files:fileKeys.sort().map(k=>[k,draft.files[k]??[]])});
}
const coordinates = {longitude:z.number().min(-180).max(180),latitude:z.number().min(-90).max(90)};
const travelPunch = z.object({...coordinates,at:z.string(),address:z.string().optional(),source:z.literal('location').optional(),staffId:z.string(),userId:z.string()});
export type TravelPunch = z.infer<typeof travelPunch>;
export interface VisitSave {
  fields?: { values: { key: string; label: string }[]; files: { key: string; label: string }[] };
  id:string; visitId:string; at:string; savedBy:string; summary:string; draft:DebuggingDraft; done:DebuggingTask[];
  appointmentAt:string|null;
  requestId?:string; requestRevision?:number; savedByUserId:string; requestHash?:string;
}
export const visitPoints = {departure:'出发', arrival:'到场', checkout:'签退', returned:'回到驻点'} as const;
export type VisitPoint = keyof typeof visitPoints;
const recordKey = {visitId:z.string().min(1).max(100), requestId:z.uuid(), revision:z.number().int().nonnegative()};
export const makeupInput = z.object({...recordKey, point:z.enum(['departure','arrival','checkout','returned']),
  actualAt:z.iso.datetime({offset:true}), reason:z.string().trim().min(1).max(1000)}).strict();
export const hoursInput = z.object({...recordKey, hours:z.number().positive(), note:z.string().trim().min(1).max(1000)}).strict();
const author = {staffId:z.string(), userId:z.string(), name:z.string(), registeredAt:z.iso.datetime()};
const makeupRecord = makeupInput.extend({...author, source:z.literal('manual'), originalAt:z.string().nullable(), previousAt:z.string().nullable()});
export const hoursRecord = hoursInput.extend(author);
export type AssistHours = z.infer<typeof hoursRecord>;
export const debuggingState=z.object({
  receiptConfirmations:z.array(z.object({at:z.string(),files:z.array(debugFile)})).optional(),
  deviceTemplates:z.record(z.string(),z.object({softwareSystem:z.string(),photoCategories:z.array(z.string())})).optional(),
  draft:debuggingDraft.default({values:{},files:{}}),
  done:z.array(z.enum(['inspection','devices','training','acceptance'])).default([]).transform(tasks=>tasks.filter((task):task is DebuggingTask=>task!=='devices')),
  appointmentAt:z.string().nullable().default(null),
  departedAt:z.string().nullable().default(null),
  pendingDeparture:z.object({visitId:z.string(),point:travelPunch}).optional(),
  returnPunch:travelPunch.nullable().default(null),
  submittedVisitCount:z.number().int().nonnegative().optional(),
  visits:z.array(z.object({id:z.string().optional(),makeups:z.array(makeupRecord).optional(),arrivalSource:z.enum(['location','manual']).optional(),departure:travelPunch.optional(),checkout:travelPunch.optional(),returned:travelPunch.optional(),arrivalHistory,departedAt:z.string().nullable().default(null),at:z.string(),longitude:z.number().nullable(),latitude:z.number().nullable(),address:z.string().default(''),staffId:z.string(),userId:z.string(),outAt:z.string().nullable(),outFile:debugFile.nullable(),signFile:debugFile.nullable().default(null),closedBySave:z.boolean().optional()})).default([]),
  receiptAt:z.string().nullable().default(null),customerToken:z.string().nullable().default(null),
  customerAt:z.string().nullable().default(null),customerEvaluation:debuggingCustomerEvaluationSchema.nullable().default(null),reviewRequired:z.boolean().nullable().default(null),
  reviewResult:z.enum(['approved','returned']).nullable().default(null),reviewNote:z.string().default(''),
  reviewAt:z.string().nullable().default(null),
  reviewHistory:z.array(z.object({changedAt:z.string(),result:z.enum(['approved','returned']),reason:z.string(),previousResult:z.enum(['approved','returned']).nullable().default(null)})).default([]),
}).strict();
export type DebuggingState=z.infer<typeof debuggingState>;
export function debuggingDraftPreparation(state:DebuggingState):boolean {
 return !state.visits.length && !state.pendingDeparture && !state.departedAt &&
   !state.done.some(task=>task!=='acceptance') && !state.receiptAt && !state.returnPunch;
}
export function hasDebugExecutionState(state:DebuggingState):boolean {
  return !debuggingDraftPreparation(state);
}
export function visitIdAt(state:DebuggingState,index:number){return state.visits[index]?.id ?? 'visit-'+(index+1);}
export type DebugVisit = DebuggingState['visits'][number];
export function pointTime(visit:DebugVisit, point:VisitPoint):string|null {
 const manual=visit.makeups?.filter(entry=>entry.point===point).at(-1);
 if(manual)return manual.actualAt;
 switch(point){
  case 'departure': return visit.departure?.at ?? visit.departedAt;
  case 'arrival': return visit.arrivalHistory?.at(-1)?.arrivalAt ?? visit.at;
  case 'checkout': return visit.checkout?.at ?? (visit.closedBySave ? null : visit.outAt);
  case 'returned': return visit.returned?.at ?? null;
 }
}
export function lockedVisits(state:DebuggingState){return state.submittedVisitCount ?? (state.reviewResult ? state.visits.length : 0);}
const revision=z.number().int().nonnegative();
export const debuggingCommand=z.discriminatedUnion('action',[
  correctArrival,
  z.object({action:z.literal('correctPunch'),revision,point:z.enum(['departure','arrival','checkout','returned']),visitIndex:z.number().int().nonnegative(),recordedAt:z.iso.datetime({offset:true}),actualAt:z.iso.datetime({offset:true}),...coordinates,address:z.string().trim().min(1).max(500)}).strict(),
  z.object({action:z.literal('appointment'),revision,appointmentAt:z.string().min(1)}).strict(),
  z.object({action:z.literal('depart'),revision,...coordinates}).strict(),
  z.object({action:z.literal('checkout'),revision,...coordinates,visitId:z.string().optional()}).strict(),
  z.object({action:z.literal('return'),revision,...coordinates,visitId:z.string().optional()}).strict(),
  z.object({action:z.literal('sign'),revision,longitude:z.number().min(-180).max(180),latitude:z.number().min(-90).max(90),file:debugFile.optional()}).strict(),
  z.object({action:z.literal('save'),revision,draft:debuggingDraft,summary:z.string().trim().max(4000).optional(),requestId:z.uuid().optional(),endVisit:z.boolean().optional()}).strict(),
  z.object({action:z.literal('autosave'),revision,draft:debuggingDraft}).strict(),
  z.object({action:z.literal('temporary'),revision,...coordinates,draft:debuggingDraft.optional(),file:debugFile}).strict(),
  z.object({action:z.literal('task'),revision,draft:debuggingDraft,task:z.enum(['inspection','training','acceptance'])}).strict(),
  z.object({action:z.literal('receipt'),revision}).strict(),
  z.object({action:z.literal('review'),revision,approve:z.boolean(),note:z.string().trim().max(4000)}).strict(),
  z.object({action:z.literal('qr'),revision}).strict(),
]);
export interface DeviceTemplateChange {subsystemId:string;name:string;previous:string[];current:string[];}
export interface DebuggingDocument {templateChanges?:DeviceTemplateChange[];readiness?:import('./debugging-readiness').DebuggingReadiness;assistHours?:AssistHours[]; assistHoursStaffId?:string; makeupStaffId?:string;saves?:VisitSave[];ticketId:string;revision:number;status:string;debuggingStatus?:DebuggingOwnStatus;currentNode?:string|null;state:DebuggingState;canEdit:boolean;parallelConstruction?:boolean;fields:DeliveryFieldDocument;inspectionContext?:DebuggingInspectionContext;}
export const DEBUGGING_VALUE_FIELDS:Record<string,{label:string;type?:string;options?:string[];placeholder?:string}>={
  equipmentConsistent:{label:'设备清单是否一致',options:['一致','不一致']},
  inconsistentNote:{label:'不一致说明',type:'textarea',placeholder:'请填写现场设备与工单清单不一致的原因'},
  constructionResult:{label:'施工结果',options:['合格','非我司施工不合格','我司施工不合格']},
  abnormalNote:{label:'异常说明',type:'textarea',placeholder:'请填写施工问题及整改措施'},
  trainingStart:{label:'培训开始时间',type:'datetime-local'},trainingEnd:{label:'培训结束时间',type:'datetime-local'},
  acceptanceNormal:{label:'是否验收正常',options:['是','否']},acceptor:{label:'验收人'},acceptanceAt:{label:'验收时间',type:'datetime-local'},
  acceptanceResult:{label:'验收结果',type:'textarea'},handoverNote:{label:'移交内容说明',type:'textarea'},acceptanceMinutes:{label:'客户评价时长（分钟）',type:'number'},
};
export function debuggingTaskErrors(task:DebuggingTask,draft:DebuggingDraft,subsystemIds:string[],acceptanceRequirement?:string|null,context?:DebuggingInspectionContext):string[]{
  const v=draft.values,errors:string[]=[];
  const required=(keys:string[])=>keys.forEach(k=>{if(!v[k]?.trim())errors.push(DEBUGGING_VALUE_FIELDS[k]?.label??k);});
  const file=(key:string,label:string)=>{if(!draft.files[key]?.length)errors.push(label);};
  if(task==='inspection'){
    required(['equipmentConsistent']);
    if(!['一致','不一致'].includes(v.equipmentConsistent))errors.push('设备清单是否一致选项');
    if(v.equipmentConsistent==='不一致')required(['inconsistentNote']);
    if(context?.checklistStatus!=='not_applicable'){
      file('constructionConfirmation','本次施工确认表图片');
      required(['constructionResult']);
      if(!(context?debuggingConstructionResults(context):['合格','非我司施工不合格','我司施工不合格']).includes(v.constructionResult))errors.push('施工结果选项');
      if(['非我司施工不合格','我司施工不合格'].includes(v.constructionResult))required(['abnormalNote']);
    }
    if(context?.checklistStatus==='missing'||context?.checklistStatus==='available'&&!context.files.length)errors.push('请先由施工服务商在施工节点上传施工检查清单');
    if(context?.checklistStatus==='unavailable')errors.push('施工检查清单读取失败，请刷新重试');
  }
  if(task==='training'){
    required(['trainingStart','trainingEnd']);file('training','客户签字培训记录');
    if((draft.files.training?.length??0)>1)errors.push('客户签字培训记录须为1份');
    if(!Number.isFinite(Date.parse(v.trainingStart))||!Number.isFinite(Date.parse(v.trainingEnd))||Date.parse(v.trainingEnd)<=Date.parse(v.trainingStart))errors.push('培训结束时间须晚于开始时间');
  }
  if(task==='acceptance'&&acceptanceRequirement==='none')return errors;
  if(task==='acceptance'){
    required(['acceptanceNormal','acceptor','acceptanceAt','acceptanceResult','handoverNote','acceptanceMinutes']);
    file('acceptance','客户签字验收移交单');
    if(v.acceptanceNormal!=='是')errors.push('验收异常须先完成整改');
    if(!Number.isFinite(Date.parse(v.acceptanceAt)))errors.push('验收时间格式');
    if(!(Number(v.acceptanceMinutes)>0))errors.push('客户评价时长须大于0');
  }
  return [...new Set(errors)];
}
