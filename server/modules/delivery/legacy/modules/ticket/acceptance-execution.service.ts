import { isAssignedEmployee } from '../../../../employee-auth/employee-actor';
import { Injectable, Inject, BadRequestException, ForbiddenException, ConflictException } from '@nestjs/common';
import { AuthNPaasService, DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, inArray, like, or, sql } from 'drizzle-orm';
import { DeliveryBotService } from '../../../delivery-bot.service';
import { ProjectManagerNotificationService } from '../../../project-manager-notification.service';
import { staff, sysParam, ticket, ticketLog, contract } from '../../database/schema';
import { DeliveryFieldsService } from './delivery-fields.service';
import { acceptanceCommand, type AcceptanceDocument } from '@shared/delivery-source/acceptance-execution';
import { readContractDeliverySource, readDeliveryFieldValues, type DeliveryFieldDocument } from '@shared/delivery-source/delivery-fields';
import { gridManagerId } from './grid-manager';
import type { TicketRow } from './ticket-support.service';
import { mapConcurrent } from '../../../map-concurrent';

const ONLINE_ASSIGNEE='1879439246345450';
const prefix='delivery-acceptance-task:',key=(id:string)=>prefix+id;
const draftKey=(id:string)=>'delivery-acceptance-draft:'+id;
const amendmentKey=(id:string)=>'delivery-acceptance-amendment:'+id;
type Plan={requirement:'online'|'offline_customer';userId:string;staffId:string|null;name:string};
type Job=Plan & {state:'pending'|'complete';card:'pending'|'sending'|'sent'|'failed';attempts:number;nextAttemptAt?:string;messageId?:string;error?:string;note:string;submittedAt?:string;submittedFiles?:AcceptanceDocument['files'];submissionHistory?:AcceptanceDocument['submissionHistory']};
@Injectable()
export class AcceptanceExecutionService {
  private timer?: ReturnType<typeof setInterval>;
  private retrying=false;
  onModuleInit(){this.timer=setInterval(()=>{if(this.retrying)return;this.retrying=true;void this.retryPending().catch(()=>{}).finally(()=>{this.retrying=false;});},60000);this.timer.unref();}
  onModuleDestroy(){if(this.timer)clearInterval(this.timer);}
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db:PostgresJsDatabase,
    private readonly fields:DeliveryFieldsService, private readonly bot:DeliveryBotService,
    private readonly auth:AuthNPaasService, private readonly managerNotifications:ProjectManagerNotificationService){}
  async plan(id:string,context?:Pick<DeliveryFieldDocument,'source'|'values'>):Promise<Plan|null>{
    const doc=context??await this.fields.get(id),requirement=doc.source.acceptanceRequirement;
    if(requirement!=='online'&&requirement!=='offline_customer')return null;
    if(requirement==='online'){
      const [person]=await this.db.select().from(staff).where(and(eq(staff.platformUserId,ONLINE_ASSIGNEE),eq(staff.status,'active'))).limit(1);
      return {requirement,userId:ONLINE_ASSIGNEE,name:'苏柳方',staffId:person?.id??null};
    }
    const manager=await this.fields.resolveManager(doc.values.province,doc.values.city,doc.values.district,doc.values.town);
    const [person]=manager.staffId?await this.db.select().from(staff).where(eq(staff.id,manager.staffId)):[];
    return {requirement,userId:person?.platformUserId??'',name:person?.name??'项目负责人待完善',staffId:person?.id??null};
  }
  async enqueue(tx:PostgresJsDatabase,id:string,plan:Plan,operator:string){
    const [draft]=await tx.select().from(sysParam).where(eq(sysParam.paramKey,draftKey(id)));
    const job:Job={...plan,state:'pending',card:'pending',attempts:0,note:draft?JSON.parse(draft.paramValue).note??'':''};
    await tx.insert(sysParam).values({paramKey:key(id),paramValue:JSON.stringify(job),createdBy:operator}).onConflictDoNothing();
  }
  private async job(id:string){
    const [row]=await this.db.select().from(sysParam).where(eq(sysParam.paramKey,key(id)));
    if(!row)throw new BadRequestException('本工单的验收任务尚未启动');
    return {row,job:JSON.parse(row.paramValue) as Job};
  }
  async plannedTask(id:string,user:string){
    if(!user)return null;
    const [saved]=await this.db.select().from(sysParam).where(eq(sysParam.paramKey,key(id)));
    const assignment=saved?JSON.parse(saved.paramValue) as Job:await this.plan(id);
    if(!assignment||!isAssignedEmployee(assignment,user))return null;
    const complete=saved&&(assignment as Job).state==='complete';
    return {id:'acceptance',label:'验收任务',complete:!!complete,progress:complete?'已完成':'待验收'};
  }
  /** List projection only. No subsystem, sales-name or complete ticket document reads. */
  async plannedTasks(rows:TicketRow[],user:string) {
    const tasks=new Map<string,{id:string;label:string;complete:boolean;progress:string}>();
    const eligible=rows.filter(row=>row.projectId&&!['pending_project','pending_dispatch'].includes(row.status));
    if(!user||!eligible.length)return tasks;
    const saved=await this.db.select({paramKey:sysParam.paramKey,paramValue:sysParam.paramValue})
      .from(sysParam).where(inArray(sysParam.paramKey,eligible.map(row=>key(row.id))));
    const jobs=new Map(saved.map(row=>[row.paramKey,JSON.parse(row.paramValue) as Job]));
    const contractIds=[...new Set(eligible.filter(row=>!jobs.has(key(row.id))).map(row=>row.contractId).filter((id):id is string=>!!id))];
    const contracts=contractIds.length
      ? await this.db.select({id:contract.id,deliverySource:contract.deliverySource}).from(contract).where(inArray(contract.id,contractIds))
      : [];
    // Request-local deduplication. Recheck the real assignment on every request.
    const plans=new Map<string,Promise<Plan|null>>();
    await mapConcurrent(eligible,4,async row=>{
      let assignment:Plan|Job|null=jobs.get(key(row.id))??null;
      if(!assignment){
        const values=readDeliveryFieldValues(row.deliveryFields??{province:row.province??'',city:row.city??'',district:row.district??''});
        const source=values.manualSource??readContractDeliverySource(contracts.find(item=>item.id===row.contractId)?.deliverySource);
        const planKey=JSON.stringify(source.acceptanceRequirement==='offline_customer'
          ? [source.acceptanceRequirement,values.province,values.city,values.district,values.town]
          : [source.acceptanceRequirement]);
        let pending=plans.get(planKey);
        if(!pending){pending=this.plan(row.id,{values,source});plans.set(planKey,pending);}
        assignment=await pending;
      }
      if(!assignment||!isAssignedEmployee(assignment,user))return;
      const complete=jobs.has(key(row.id))&&(assignment as Job).state==='complete';
      tasks.set(row.id,{id:'acceptance',label:'验收任务',complete,progress:complete?'已完成':'待验收'});
    });
    return tasks;
  }
  async candidateIds(user:string,actor:string){
    // Parameter values are text and may contain unrelated non-JSON settings. Read only
    // acceptance assignments, then parse each one without casting the parameter table.
    const saved=await this.db.select({paramKey:sysParam.paramKey,paramValue:sysParam.paramValue})
      .from(sysParam).where(like(sysParam.paramKey,prefix+'%'));
    const assignedIds:string[]=[];
    for(const row of saved){
      const id=row.paramKey.slice(prefix.length);
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))continue;
      try{
        if(isAssignedEmployee(JSON.parse(row.paramValue) as {userId?:unknown;staffId?:unknown},user))assignedIds.push(id);
      }catch{ /* A malformed setting must not break the entire mobile work list. */ }
    }
    const requirement=sql<string>`COALESCE(${ticket.deliveryFields}->'manualSource'->>'acceptanceRequirement',${contract.deliverySource}->>'acceptanceRequirement','')`;
    const rows=await this.db.select({id:ticket.id}).from(ticket).leftJoin(contract,eq(ticket.contractId,contract.id)).where(and(eq(ticket.ticketType,'delivery'),or(
      ...(assignedIds.length?[inArray(ticket.id,assignedIds)]:[]),
      and(sql`${requirement}='online'`,sql`${user}=${ONLINE_ASSIGNEE}`),
      and(sql`${requirement}='offline_customer'`,sql`${actor}<>''`,or(sql`${ticket.deliveryFields}->>'projectManagerStaffId'=${actor}`,sql`${gridManagerId}::text=${actor}`))
    )));
    return rows.map(row=>row.id);
  }
  async get(id:string,user:string,manager=false):Promise<AcceptanceDocument>{
    const [saved]=await this.db.select().from(sysParam).where(eq(sysParam.paramKey,key(id)));
    const assignment=saved?JSON.parse(saved.paramValue) as Job:await this.plan(id);
    if(!assignment)throw new BadRequestException('本工单无需办理验收');
    const job:Job=saved?assignment as Job:{...assignment,state:'pending',card:'pending',attempts:0,note:''};
    if(!manager&&!isAssignedEmployee(job,user))throw new ForbiddenException('仅本工单指定验收人员可查看和办理');
    const [row]=await this.db.select().from(ticket).where(eq(ticket.id,id));
    if(!row||row.ticketType!=='delivery')throw new BadRequestException('工单不存在');
    const fields=await this.fields.get(id);
    const canAmend=!!saved&&isAssignedEmployee(job,user)&&job.state==='complete'&&row.currentNode==='acceptance'&&row.status==='completed';
    const canSubmit=canAmend||!!saved&&isAssignedEmployee(job,user)&&job.state==='pending'&&row.currentNode==='acceptance'&&row.status==='pending_acceptance';
    const canPrepare=isAssignedEmployee(job,user)&&job.state==='pending'&&row.currentNode==='debugging'&&['pending_subsystem','pending_debugging','pending_accept','accepted','appointed','in_progress','pending_customer_acceptance','pending_internal_acceptance'].includes(row.status);
    const [draft]=!saved?await this.db.select().from(sysParam).where(eq(sysParam.paramKey,draftKey(id))):[];
    const [amendment]=saved&&job.state==='complete'?await this.db.select().from(sysParam).where(eq(sysParam.paramKey,amendmentKey(id))):[];
    const amendmentValue=amendment?JSON.parse(amendment.paramValue) as {files?:AcceptanceDocument['files'];note?:string}:{};
    const hasDraft=!manager&&Array.isArray(amendmentValue.files);
    return {ticketId:id,ticketNo:row.ticketNo,projectName:fields.projectName,requirement:job.requirement,
      assigneeName:job.name,revision:row.deliveryRevision,state:job.state,started:!!saved,
      canEdit:canSubmit||canPrepare,canSubmit,
      submittedAt:job.submittedAt,
      files:hasDraft?amendmentValue.files!:readDeliveryFieldValues(row.deliveryFields).acceptanceFiles,
      note:hasDraft?amendmentValue.note??'':draft?JSON.parse(draft.paramValue).note??'':job.note,
      hasDraft,submissionHistory:job.submissionHistory??[]};
  }
  async command(id:string,input:unknown,user:string){
    const parsed=acceptanceCommand.safeParse(input);
    if(!parsed.success)throw new BadRequestException(parsed.error.issues[0]?.message??'验收资料格式不正确');
    const body=parsed.data;
    const doc=await this.get(id,user);
    if(!doc.started){
      if(body.action==='submit')throw new BadRequestException('尚未进入验收阶段，仅可上传和暂存附件');
      if(!doc.canEdit)throw new BadRequestException('当前验收节点不可办理');
      if(body.revision!==doc.revision)throw new ConflictException('工单已更新，请刷新后再暂存');
      for(const file of body.files)if(!file.filePath.startsWith('delivery-acceptance/'+id+'/')&&!file.filePath.startsWith('delivery/'+id+'/'))throw new BadRequestException('附件必须上传到本工单验收目录');
      await this.db.transaction(async tx=>{
        const [row]=await tx.select().from(ticket).where(eq(ticket.id,id)).for('update');
        if(!row||row.currentNode!=='debugging'||row.status==='cancelled')throw new ConflictException('工单已流转，请刷新后再暂存');
        const updated=await tx.update(ticket).set({deliveryFields:{...readDeliveryFieldValues(row.deliveryFields),acceptanceFiles:body.files},deliveryRevision:doc.revision+1,updatedBy:user,updatedAt:new Date()}).where(and(eq(ticket.id,id),eq(ticket.currentNode,'debugging'),eq(ticket.status,row.status),eq(ticket.deliveryRevision,body.revision))).returning({id:ticket.id});
        if(!updated.length)throw new ConflictException('工单已更新，请刷新后再暂存');
        await tx.insert(sysParam).values({paramKey:draftKey(id),paramValue:JSON.stringify({note:body.note}),createdBy:user}).onConflictDoNothing();
        await tx.update(sysParam).set({paramValue:JSON.stringify({note:body.note}),updatedAt:new Date(),updatedBy:user}).where(eq(sysParam.paramKey,draftKey(id)));
        await this.managerNotifications.progress(tx,{...row,deliveryRevision:doc.revision+1},'acceptance-draft-saved','验收资料已暂存，尚未提交。',user);
        await tx.insert(ticketLog).values({ticketId:id,operator:user,action:'delivery_acceptance_save',content:'调试期间提前暂存验收资料（不启动验收，不推进节点）'});
      });
      await this.managerNotifications.deliver(id);
      return this.get(id,user);
    }
    const initial=await this.job(id);
    if(!doc.canEdit)throw new BadRequestException('当前验收节点不可办理');
    const amending=initial.job.state==='complete';
    if(amending&&!doc.hasDraft&&body.action==='submit'&&JSON.stringify(initial.job.submittedFiles)===JSON.stringify(body.files)&&initial.job.note===body.note)return doc;
    if(body.action==='submit'&&!doc.canSubmit)throw new BadRequestException('尚未进入验收阶段，仅可上传和暂存附件');
    if(body.revision!==doc.revision)throw new ConflictException('工单已更新，请刷新后再提交');
    if(body.action==='submit'&&!body.files.length)throw new BadRequestException('请上传验收附件后提交');
    for(const file of body.files)if(!file.filePath.startsWith('delivery-acceptance/'+id+'/')&&!file.filePath.startsWith('delivery/'+id+'/'))throw new BadRequestException('附件必须上传到本工单验收目录');
    await this.db.transaction(async tx=>{
      const [row]=await tx.select().from(ticket).where(eq(ticket.id,id)).for('update');
      if(!row)throw new ConflictException('工单已流转或资料已更新，请刷新');
      const {job}=initial;
      const now=new Date();
      const updated=await tx.update(ticket).set({
        ...(!(amending&&body.action==='save')?{deliveryFields:{...readDeliveryFieldValues(row.deliveryFields),acceptanceFiles:body.files}}:{}),
        deliveryRevision:doc.revision+1,updatedBy:user,updatedAt:now,
        ...(body.action==='submit'&&!amending?{status:'completed',acceptAt:now,closedAt:now}:{})})
        .where(and(eq(ticket.id,id),eq(ticket.currentNode,'acceptance'),eq(ticket.status,amending?'completed':'pending_acceptance'),eq(ticket.deliveryRevision,body.revision))).returning({id:ticket.id});
      if(!updated.length)throw new ConflictException('工单已流转或资料已更新，请刷新');
      const history=amending&&body.action==='submit'&&job.submittedAt
        ?[...(job.submissionHistory??[]),{submittedAt:job.submittedAt,files:job.submittedFiles??readDeliveryFieldValues(row.deliveryFields).acceptanceFiles,note:job.note}]
        :job.submissionHistory;
      const saved=await tx.update(sysParam).set({paramValue:JSON.stringify({...job,
        ...(!(amending&&body.action==='save')?{note:body.note}:{}),
        ...(body.action==='submit'?{state:'complete',submittedAt:now.toISOString(),submittedFiles:body.files,submissionHistory:history}:{})}),updatedAt:now,updatedBy:user})
        .where(and(eq(sysParam.paramKey,key(id)),eq(sysParam.paramValue,initial.row.paramValue))).returning({id:sysParam.id});
      if(!saved.length)throw new ConflictException('验收任务已更新，请刷新');
      if(body.action==='submit')await this.managerNotifications.progress(tx,{...row,deliveryRevision:doc.revision+1},'acceptance-completed','验收资料已提交，验收路线已完成。',user);
      else await this.managerNotifications.progress(tx,{...row,deliveryRevision:doc.revision+1},'acceptance-draft-saved','验收资料已暂存，尚未提交。',user);
      if(amending&&body.action==='save'){
        const draftValue=JSON.stringify({files:body.files,note:body.note});
        await tx.insert(sysParam).values({paramKey:amendmentKey(id),paramValue:draftValue,createdBy:user}).onConflictDoNothing();
        await tx.update(sysParam).set({paramValue:draftValue,updatedAt:now,updatedBy:user}).where(eq(sysParam.paramKey,amendmentKey(id)));
      }else if(amending){
        await tx.update(sysParam).set({paramValue:'{}',updatedAt:now,updatedBy:user}).where(eq(sysParam.paramKey,amendmentKey(id)));
      }
      await tx.insert(ticketLog).values({ticketId:id,operator:user,action:'delivery_acceptance_'+body.action,
        content:amending?(body.action==='submit'?'验收资料再次提交成功，历史提交已保留，工单保持已完成':'暂存验收修改（未再次提交，原提交资料保留）'):
          body.action==='submit'?'验收资料提交成功，验收节点已完成':'保存验收资料（未提交，不推进节点）'});
    });
    await this.managerNotifications.deliver(id);
    return this.get(id,user);
  }
  async notify(id:string){try{await this.sendNotification(id);}catch{/* Preserve committed workflow state; the durable task is retried independently. */}}
  async reassignUnsubmitted(id:string,operator:string){
    const [row]=await this.db.select().from(ticket).where(eq(ticket.id,id));
    if(!row||row.ticketType!=='delivery'||row.currentNode!=='acceptance'||row.status!=='pending_acceptance')return {reassigned:false};
    const [saved]=await this.db.select().from(sysParam).where(eq(sysParam.paramKey,key(id)));
    if(!saved)return {reassigned:false};
    const oldJob=JSON.parse(saved.paramValue) as Job;
    if(oldJob.state!=='pending')return {reassigned:false};
    const plan=await this.plan(id);
    if(!plan)return {reassigned:false};
    const changed=plan.userId!==oldJob.userId||plan.staffId!==oldJob.staffId;
    if(!changed)return {reassigned:false};
    const nextJob:Job={...plan,state:'pending',card:'pending',attempts:0,note:oldJob.note};
    const claimed=await this.db.update(sysParam).set({paramValue:JSON.stringify(nextJob),updatedAt:new Date(),updatedBy:operator})
      .where(and(eq(sysParam.paramKey,key(id)),eq(sysParam.paramValue,saved.paramValue))).returning({id:sysParam.id});
    if(!claimed.length)return {reassigned:false};
    if(oldJob.messageId){
      try{await this.bot.updateCard(oldJob.messageId,{
        header:{template:'grey',title:{tag:'plain_text',content:'交付工单：验收待办已作废'}},
        elements:[{tag:'div',text:{tag:'plain_text',content:'工单号：'+row.ticketNo+'\n项目已变更，原验收待办不再适用。'}}],
      });}catch{/* The new acceptance task remains retryable even if old-card closure fails. */}}
    await this.db.update(ticket).set({handlerStaffId:plan.staffId,updatedBy:operator,updatedAt:new Date()})
      .where(and(eq(ticket.id,id),eq(ticket.currentNode,'acceptance'),eq(ticket.status,'pending_acceptance')));
    await this.db.insert(ticketLog).values({ticketId:id,operator,action:'delivery_acceptance_reassigned',
      content:JSON.stringify({from:oldJob.name,to:plan.name,fromStaffId:oldJob.staffId??null,toStaffId:plan.staffId,submitted:false})});
    await this.notify(id);
    return {reassigned:true};
  }
  private async sendNotification(id:string){
    const {row,job}=await this.job(id);
    if(job.requirement==='online')return;
    if(job.card==='sent'||job.state==='complete'||job.attempts>=5||(job.nextAttemptAt&&Date.parse(job.nextAttemptAt)>Date.now()))return;
    const leased=JSON.stringify({...job,card:'sending',nextAttemptAt:new Date(Date.now()+120000).toISOString()});
    const claimed=await this.db.update(sysParam).set({paramValue:leased,updatedAt:new Date()}).where(and(eq(sysParam.paramKey,key(id)),eq(sysParam.paramValue,row.paramValue))).returning({id:sysParam.id});
    if(!claimed.length)return;
    try{
      const [ticketRow]=await this.db.select().from(ticket).where(eq(ticket.id,id));
      if(ticketRow.currentNode!=='acceptance'||ticketRow.status!=='pending_acceptance')throw new Error('验收节点已流转，当前不发送待办通知');
      if(!job.userId){const repaired=await this.plan(id);if(repaired?.userId){Object.assign(job,repaired);await this.db.update(ticket).set({handlerStaffId:repaired.staffId}).where(and(eq(ticket.id,id),eq(ticket.currentNode,'acceptance'),eq(ticket.status,'pending_acceptance')));}}
      if(!job.userId)throw new Error('项目负责人未绑定飞书账号，验收任务保留待处理');
      const [receiver]=await this.auth.getBatchLarkUserIds([job.userId]);
      if(!receiver)throw new Error('验收人员飞书身份未匹配');
      const data=await this.bot.associationCard(receiver,{
        header:{template:'blue',title:{tag:'plain_text',content:'交付工单：请提交验收资料'}},
        elements:[{tag:'div',text:{tag:'plain_text',content:'工单号：'+ticketRow.ticketNo+'\n'+ticketRow.title+'\n线下验收－客户模板，请上传附件并提交，完成本工单验收节点。'}},
        {tag:'action',actions:[{tag:'button',type:'primary',text:{tag:'plain_text',content:'查看执行工单'},url:'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/work/'+id+'?category=acceptance&task=acceptance'}]}],
      },'accept-'+id,'user_id');
      job.card='sent';job.messageId=data.message_id;delete job.error;
    }catch(error){job.card='failed';job.attempts++;job.error=error instanceof Error?error.message:'验收通知发送失败';job.nextAttemptAt=new Date(Date.now()+Math.min(600000,30000*2**job.attempts)).toISOString();}
    // Compare-and-swap preserves a simultaneous submission instead of replacing it.
    await this.db.update(sysParam).set({paramValue:JSON.stringify(job),updatedAt:new Date()}).where(and(eq(sysParam.paramKey,key(id)),eq(sysParam.paramValue,leased)));
    await this.db.insert(ticketLog).values({ticketId:id,operator:row.createdBy,action:'delivery_acceptance_notification',content:job.card==='sent'?'已向'+job.name+'个人推送验收任务（含具体交付工单入口）':'验收通知发送失败：'+job.error});
  }
  async retryPending(){
    const rows=await this.db.select().from(sysParam).where(sql`${sysParam.paramKey} LIKE ${prefix+'%'} AND ${sysParam.paramValue}::jsonb->>'state'='pending' AND ${sysParam.paramValue}::jsonb->>'requirement'<>'online' AND ${sysParam.paramValue}::jsonb->>'card'<>'sent' AND COALESCE((${sysParam.paramValue}::jsonb->>'attempts')::int,0)<5`).limit(100);
    for(const row of rows)await this.notify(row.paramKey.slice(prefix.length));
  }
}
