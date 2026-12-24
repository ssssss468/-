import {ConstructionReviewNotificationsService} from './construction-review-notifications.service';
import {AcceptanceExecutionService} from './acceptance-execution.service';
import {ProjectManagerNotificationService} from '../../../project-manager-notification.service';
import {mobileTasks} from './mobile-work.tasks';
import {mobileWorkInfo,mobileWorkStaffIds} from './mobile-work.info';
import {Injectable,Inject,BadRequestException} from '@nestjs/common';
import {DRIZZLE_DATABASE,type PostgresJsDatabase} from '@lark-apaas/fullstack-nestjs-core';
import {eq,like,and} from 'drizzle-orm';
import {REVIEW_SCENES,findReviewScene,type ReviewSceneRecord} from '../../../../../../shared/delivery-source/review-scenes';
import {contract,staff,serviceGrid,serviceProject,sysParam,ticket} from '../../database/schema';
import {ArchiveService} from '../archive/archive.service';import {ProjectService} from '../project/project.service';
import {TicketFlowService} from './ticket-flow.service';import {DeliveryFieldsService} from './delivery-fields.service';import {TicketSupportService} from './ticket-support.service';
import {readDeliveryFieldValues,readContractDeliverySource} from '../../../../../../shared/delivery-source/delivery-fields';
import {BriefingService} from './briefing.service';import {ConstructionExecutionService} from './construction-execution.service';import {DebuggingExecutionService} from './debugging-execution.service';
import {ConstructionBudgetService} from '../../../construction-budget.service';
const PREFIX='【评审测试20261207】',KEY='review-scene-v1:';
@Injectable() export class ReviewScenesService {
 constructor(@Inject(DRIZZLE_DATABASE)private readonly db:PostgresJsDatabase,private readonly archive:ArchiveService,private readonly projects:ProjectService,private readonly flow:TicketFlowService,private readonly fields:DeliveryFieldsService,private readonly support:TicketSupportService,private readonly reviews:ConstructionReviewNotificationsService,private readonly acceptance:AcceptanceExecutionService,private readonly budget:ConstructionBudgetService,private readonly debugging:DebuggingExecutionService,private readonly managerNotifications:ProjectManagerNotificationService){}
 async records(){const rows=await this.db.select().from(sysParam).where(like(sysParam.paramKey,KEY+'%'));return rows.map(r=>JSON.parse(r.paramValue) as ReviewSceneRecord);}
 async list(){return {scenes:REVIEW_SCENES,records:await this.records(),note:'仅评审样例；工单由PC建单服务创建，未模拟ERP/CRM真实同步或真实定位'};}
 private async person(name:string,type:'internal_engineer'|'provider_engineer',phone:string){const rows=await this.db.select({id:staff.id}).from(staff).where(eq(staff.name,PREFIX+name)).limit(1);return rows[0]?.id??(await this.archive.createStaff({name:PREFIX+name,staffType:type,phone,status:'active'})).id;}
 async create(sceneId:string,operator:string){
  const scene=findReviewScene(sceneId);if(!scene)throw new BadRequestException('评审场景不存在');
  const records=await this.records();const existing=records.find(r=>r.sceneId===sceneId)||records.find(r=>r.sceneId===scene.id);if(existing){await this.prepare(existing.ticketId,operator);return existing;}sceneId=scene.id;
  const trainer=await this.person('调试人员','internal_engineer','19900000001');
  const worker=await this.person('施工人员','provider_engineer','19900000002');
  let grid=(await this.db.select({id:serviceGrid.id}).from(serviceGrid).where(eq(serviceGrid.name,PREFIX+'专用网格')).limit(1))[0]?.id;
  if(!grid)grid=(await this.archive.createGrid({name:PREFIX+'专用网格',province:'评审测试省',city:'评审测试市',district:'评审测试区',staffId:trainer,status:'active'})).id;
  let project=(await this.db.select({id:serviceProject.id}).from(serviceProject).where(eq(serviceProject.name,PREFIX+'虚拟项目')).limit(1))[0]?.id;
  if(!project)project=(await this.projects.createProject({name:PREFIX+'虚拟项目',address:'评审虚拟现场（非真实位置）',province:'评审测试省',city:'评审测试市',district:'评审测试区',gridId:grid,status:'active',remark:'仅评审场景，非真实项目'})).id;
  const title=PREFIX+scene.id,orderNo='REVIEW-'+scene.id;
  let contractId=(await this.db.select({id:contract.id}).from(contract).where(eq(contract.title,title)).limit(1))[0]?.id;
  if(!contractId)contractId=(await this.archive.createContract({title,docType:'sales_contract',projectId:project,needConstruction:scene.stage==='construction',debugMode:scene.debugMode,status:'effective',orderNo,remark:'评审样例合同；不是ERP来源数据'})).id;
  const source=readContractDeliverySource({salesUserId:operator,serviceLevel:'',surveyTicketNo:'REVIEW-SURVEY-'+scene.listType,acceptanceRequirement:scene.acceptance,materialOrderNo:orderNo,materialRows:[{serviceMaterialCode:'REVIEW-'+scene.listType,materialList:scene.label.split(' / ').at(-1)}]});
  // Test source fixtures are prepared by the PC review operation, never by H5.
  await this.db.update(contract).set({deliverySource:source,updatedBy:operator,updatedAt:new Date()}).where(eq(contract.id,contractId));
  const duplicate=await this.db.select().from(ticket).where(and(eq(ticket.contractId,contractId),eq(ticket.ticketType,'delivery'))).limit(1);
  const created=duplicate[0]??await this.flow.createDelivery({contractId,projectId:project,orderNo,needConstruction:scene.stage==='construction',debugMode:scene.debugMode,source:{salesUserId:source.salesUserId,salesName:source.salesName,serviceLevel:'',surveyTicketNo:source.surveyTicketNo,acceptanceRequirement:source.acceptanceRequirement},values:readDeliveryFieldValues({province:'评审测试省',city:'评审测试市',district:'评审测试区',serviceAddress:'评审虚拟现场（非真实位置）',longitude:0,latitude:0,parkingContact:'评审测试联系人',parkingContactPhone:'仅测试-不可联系',operatorInfo:'评审测试管理方（非业务单位）',plannedConstructionStart:'2026-12-08T09:00:00+08:00',plannedConstructionEnd:'2026-12-09T18:00:00+08:00',serviceMaterialCode:'REVIEW-'+scene.listType})},operator,'record');
  const mapping:ReviewSceneRecord={sceneId,ticketId:created.id,ticketNo:created.ticketNo,projectId:project,createdAt:new Date().toISOString(),source:'pc_create_delivery'};
  await this.prepare(created.id,operator);
  await this.db.insert(sysParam).values({paramKey:KEY+sceneId,paramValue:JSON.stringify(mapping),remark:'PC评审工单映射；仅测试',createdBy:operator}).onConflictDoNothing();
  await this.support.writeLog(created.id,'review_scene_created','PC评审建单：'+scene.label+'；虚拟坐标0,0非实际现场；未发生外部派单',operator);
  return {...mapping,workerStaffId:worker,trainerStaffId:trainer};
 }
 private async prepare(id:string,operator:string){
  const row=await this.support.getTicketOrThrow(id),raw=(row.deliveryFields??{}) as Record<string,unknown>;const contractRow=(await this.db.select({title:contract.title}).from(contract).where(eq(contract.id,row.contractId!)).limit(1))[0];if(!contractRow?.title.startsWith(PREFIX))throw new BadRequestException('只允许准备专用评审工单');
  const manager=await this.fields.resolveManager(String(raw.province??''),String(raw.city??''),String(raw.district??''));if(!manager.staffId)throw new BadRequestException('评审网格未就绪');
  if(raw.projectManagerStaffId!==manager.staffId||row.gridId!==manager.gridId){await this.db.update(ticket).set({deliveryFields:{...raw,projectManagerStaffId:manager.staffId},gridId:manager.gridId,updatedBy:operator,updatedAt:new Date()}).where(eq(ticket.id,id));await this.support.writeLog(id,'review_fixture_repair','PC评审前置字段校正；仅专用评审工单',operator);}
  if(row.currentNode==='acceptance'&&row.status==='pending_acceptance'&&!row.handlerStaffId){const reviewer=await this.person('调试人员','internal_engineer','19900000001');await this.db.update(ticket).set({handlerStaffId:reviewer,updatedBy:operator,updatedAt:new Date()}).where(eq(ticket.id,id));await this.support.writeLog(id,'review_acceptance_assignment','PC评审准备：为专用测试验收任务指定办理人员，仅供读取任务和资料；不代表上游施工已完成',operator);}
  if(row.status==='pending_dispatch'){const worker=await this.person('施工人员','provider_engineer','19900000002');await this.support.writeLog(id,'review_dispatch_fixture','PC准备评审前置状态：模拟外部派单回填，非真实外部系统调用',operator);await this.fields.receiveConstructionDispatch(id,{constructionStaffId:worker,revision:row.deliveryRevision??0});}
 }
 async detail(sceneId:string,mobile=false){const mapping=(await this.records()).find(r=>r.sceneId===sceneId);if(!mapping)throw new BadRequestException('请先在PC端创建本场景工单');const work=await this.support.getTicketDetail(mapping.ticketId),doc=await this.fields.get(mapping.ticketId);return {mapping,scene:findReviewScene(sceneId),ticket:mobile?{id:work.id,ticketNo:work.ticketNo,title:work.title,ticketType:work.ticketType,currentNode:work.currentNode,status:work.status,displayStatus:work.displayStatus,needConstruction:work.needConstruction,checkinAt:work.checkinAt,handlerStaffName:work.handlerStaffName,logs:[],execRecords:[]}:work,fields:mobile?{...doc,values:readDeliveryFieldValues({parkingContact:doc.values.parkingContact,plannedConstructionStart:doc.values.plannedConstructionStart,plannedConstructionEnd:doc.values.plannedConstructionEnd,serviceAddress:doc.values.serviceAddress}),source:readContractDeliverySource({}),subsystems:[],missingFields:[],materialRows:[]}:doc};}
 async mobileWorks(role:string){
  if(!['worker','trainer'].includes(role))throw new BadRequestException('请选择施工或调试角色');
  const records=await this.records(),items=[];
  for(let i=0;i<records.length;i+=8)items.push(...await Promise.all(records.slice(i,i+8).map(record=>this.mobileWork(record.sceneId,role,record))));
  return items.filter(item=>item.tasks.length>0);
 }
 async mobileWork(sceneId:string,role:string,known?:ReviewSceneRecord){
  if(!['worker','trainer'].includes(role))throw new BadRequestException('请选择施工或调试角色');
  const mapping=known??(await this.records()).find(record=>record.sceneId===sceneId);if(!mapping)throw new BadRequestException('请先在PC端创建本场景工单');
  const row=await this.support.getTicketOrThrow(mapping.ticketId);
  const source=(await this.db.select({title:contract.title,docNo:contract.docNo}).from(contract).where(eq(contract.id,row.contractId!)).limit(1))[0];if(!source?.title.startsWith(PREFIX))throw new BadRequestException('仅允许预览专用评审工单');
  const actor=(await this.db.select().from(staff).where(eq(staff.name,PREFIX+(role==='worker'?'施工人员':'调试人员'))).limit(1))[0];if(!actor)throw new BadRequestException('评审人员未创建');
  const doc=await this.fields.get(row.id),ids=mobileWorkStaffIds(row,doc.values);
  const debugState=await this.debugging.state(row.id);
  const statusMap=await this.support.nodeStatusesFor([row]);
  const displayStatus=await this.support.displayStatusFor(row);
  const tasks=mobileTasks(row,actor.id,false,statusMap.get(row.id));
  const [staffNames,debugging]=await Promise.all([
   this.support.loadStaffNames([...Object.values(ids),doc.values.assistDebugStaffId].filter((value):value is string=>!!value)),
   tasks.some(({id})=>id==='debugging')?debugState:undefined,
  ]);
  const acceptanceTask=await this.acceptance.plannedTask(row.id,actor.platformUserId??'');
  const acceptanceNode=statusMap.get(row.id)?.find(status=>status.node==='acceptance');
  const unifiedAcceptance=acceptanceTask?{...acceptanceTask,complete:acceptanceNode?acceptanceNode.statusCode==='completed':acceptanceTask.complete,progress:acceptanceNode?.statusLabel??acceptanceTask.progress}:null;
  const info=mobileWorkInfo(row,doc,staffNames,{debugging,canViewAcceptanceFiles:!!acceptanceTask});
  return {sceneId,sceneLabel:findReviewScene(sceneId)?.label,id:row.id,ticketNo:row.ticketNo,contractNo:source.docNo??null,nodeStatuses:statusMap.get(row.id)??[],projectName:doc.projectName,serviceAddress:doc.values.serviceAddress||row.serviceAddress,createdAt:row.createdAt.toISOString(),tasks:[...tasks,...(unifiedAcceptance?[unifiedAcceptance]:[])],info,context:{id:row.id,ticketNo:row.ticketNo,ticketType:row.ticketType,title:row.title,status:row.status,displayStatus,currentNode:row.currentNode,needConstruction:row.needConstruction,checkinAt:row.checkinAt?.toISOString()??null}};
 }
 async task(sceneId:string,kind:string,role:string,userId:string,body?:unknown){
  if(!['worker','trainer'].includes(role)||!['briefing','construction','debugging'].includes(kind))throw new BadRequestException('评审任务或角色无效');
  const mapping=(await this.records()).find(r=>r.sceneId===sceneId),scene=findReviewScene(sceneId);if(!mapping||!scene)throw new BadRequestException('请先在PC端创建本场景');
  const scoped=await this.support.getTicketOrThrow(mapping.ticketId),scopedContract=(await this.db.select({title:contract.title}).from(contract).where(eq(contract.id,scoped.contractId!)).limit(1))[0];if(!scopedContract?.title.startsWith(PREFIX))throw new BadRequestException('评审接口禁止操作正式工单');
  const person=(await this.db.select().from(staff).where(eq(staff.name,PREFIX+(role==='worker'?'施工人员':'调试人员'))).limit(1))[0];if(!person)throw new BadRequestException('评审人员尚未创建');
  if((kind==='construction'&&role!=='worker')||(kind==='debugging'&&role!=='trainer'))throw new BadRequestException('该评审角色不负责此任务');
  const briefing=new BriefingService(this.db,this.support,this.fields);briefing.actor=async()=>person.id;
  const construction=new ConstructionExecutionService(this.db,this.support,this.fields,briefing,this.acceptance,this.budget,this.managerNotifications,this.reviews),debugging=new DebuggingExecutionService(this.db,this.support,this.fields,this.managerNotifications,undefined,this.acceptance,undefined,undefined,undefined);debugging.actor=async()=>person;
  const originalGet=construction.get.bind(construction);construction.get=async id=>{const doc=await originalGet(id);if(id!==mapping.ticketId)throw new BadRequestException('评审不允许访问其他工单');doc.requirementsReady=true;doc.budgetError=undefined;doc.requirements=[...doc.requirements,...(scene.listType==='island'?[{key:'island',label:'新建安全岛',min:2,max:3,stage:'process' as const}]:scene.listType==='loop'?[{key:'loop',label:'地感线圈埋设',min:2,max:3,stage:'process' as const},{key:'slot',label:'切槽埋管',min:2,max:3,stage:'process' as const}]:[])];return doc;};
  if(body)await this.support.writeLog(mapping.ticketId,'review_operation',JSON.stringify({review:true,role,task:kind,action:typeof body==='object'&&body&&'action'in body?body.action:'unknown',note:'仅评审样例执行，实际操作人为当前管理员；清单为固定评审样例，不代表AI识别或真实外部集成'}),userId);
  if(kind==='briefing')return body?briefing.command(mapping.ticketId,body,userId):briefing.get(mapping.ticketId,userId);
  if(kind==='construction')return body?construction.command(mapping.ticketId,body,userId):construction.get(mapping.ticketId);
  return body?debugging.command(mapping.ticketId,body,userId):debugging.get(mapping.ticketId,userId);
 }
 async pcFixture(sceneId:string,kind:string,operator:string){
  const mapping=(await this.records()).find(r=>r.sceneId===sceneId);if(!mapping)throw new BadRequestException('场景工单未创建');await this.prepare(mapping.ticketId,operator);
  const row=await this.support.getTicketOrThrow(mapping.ticketId),doc=await this.fields.get(mapping.ticketId);
  if(kind==='subsystem'){
   if(row.currentNode!=='debugging')throw new BadRequestException('请先完成施工执行');
   if(!doc.values.subsystemIds.length)throw new BadRequestException('请先打开本工单的子系统关联区，选择本项目正式Base档案并保存，再继续评审；评审准备不再自动新建旧SQL子系统');
  }else if(kind==='customer'){
   await this.support.writeLog(mapping.ticketId,'review_external_result','管理员模拟客户回传，仅评审样例，不代表真实客户提交',operator);
   if(row.currentNode==='construction'){
    const briefing=new BriefingService(this.db,this.support,this.fields),service=new ConstructionExecutionService(this.db,this.support,this.fields,briefing,this.acceptance,this.budget,this.managerNotifications),state=(await service.get(mapping.ticketId)).state;if(!state.customerToken)throw new BadRequestException('当前没有客户验收任务');await service.confirmCustomer(mapping.ticketId,state.customerToken,{qualityRating:5,serviceRating:5,efficiencyRating:5});
   }else if(row.currentNode==='debugging'){
    const service=new DebuggingExecutionService(this.db,this.support,this.fields,this.managerNotifications,undefined,this.acceptance,undefined,undefined,undefined),token=await service.ensureCustomerToken(mapping.ticketId,operator);if(!token)throw new BadRequestException('当前没有客户验收任务');await service.confirmCustomer(mapping.ticketId,token,{},{userId:operator});
   }else throw new BadRequestException('当前没有客户验收任务');
  }else throw new BadRequestException('评审前置动作无效');
  return this.detail(sceneId);
 }
}
