import {Inject,Injectable,ForbiddenException} from '@nestjs/common';
import {AuthNPaasService,DRIZZLE_DATABASE,type PostgresJsDatabase} from '@lark-apaas/fullstack-nestjs-core';
import {and,eq,sql} from 'drizzle-orm';
import {randomUUID} from 'node:crypto';
import {DeliveryBotService} from '../../../delivery-bot.service';
import {sysParam,staff,ticketLog} from '../../database/schema';
import {readDeliveryFieldValues} from '@shared/delivery-source/delivery-fields';
import type {TicketRow} from './ticket-support.service';
import {DEFAULT_REVIEW_CHATS} from './review-chat-config';
import {ReviewNoticeUnboundError,decideReviewNoticeFailure,reviewNoticeLog,reviewOpsAlertCard,reviewAlertLog} from './review-notice-policy';
import {ReviewChatConfigService} from './review-chat-config.service';
import {DeliveryPermissionService,DELIVERY_MANAGER_ROLES} from '../settings/delivery-permission.service';
import {isExternalDebugTicketById} from './external-debug-ticket';
const PREFIX='debugging-review-notice:';
/** 默认调试审核群（配置缺失/读取失败时的回退值；运行时一律走 ReviewChatConfigService.resolve()）。 */
export const DEBUG_REVIEW_CHAT=DEFAULT_REVIEW_CHATS.debugging;
@Injectable()
export class DebuggingReviewNotificationsService{
 private timer?:ReturnType<typeof setInterval>;private running=false;
 constructor(@Inject(DRIZZLE_DATABASE)private db:PostgresJsDatabase,private bot:DeliveryBotService,private auth:AuthNPaasService,private chats:ReviewChatConfigService,private deliveryPermissions:DeliveryPermissionService){}
 onModuleInit(){this.timer=setInterval(()=>{if(this.running)return;this.running=true;void this.flush().catch(()=>{}).finally(()=>this.running=false);},60000);this.timer.unref();}
 onModuleDestroy(){if(this.timer)clearInterval(this.timer);}
 async requireReviewer(user:string,ticketId:string,roles?:string[]){if(roles?.some(role=>DELIVERY_MANAGER_ROLES.includes(role)))return;const staffId=await this.deliveryPermissions.resolveStaffIdByUserId(user);const perms=await this.deliveryPermissions.permissionsForStaff(staffId,roles);if(perms.has('delivery_debugging:review'))return;if(perms.has('delivery_debugging:external_review')&&await isExternalDebugTicketById(this.db,ticketId))return;throw new ForbiddenException('仅具备调试审核权限的人员可审核本工单');}
 async enqueue(tx:PostgresJsDatabase,row:TicketRow,kind:'submit'|'reject',reason=''){
  const payload={id:row.id,title:row.title,ticketNo:row.ticketNo,kind,reason,staffId:readDeliveryFieldValues(row.deliveryFields??{}).debugStaffId||row.handlerStaffId,uuid:randomUUID(),state:'pending',attempts:0,next:0};
  await tx.insert(sysParam).values({paramKey:PREFIX+row.id+':'+(row.deliveryRevision??0)+':'+kind,paramValue:JSON.stringify(payload),createdBy:row.updatedBy||row.createdBy}).onConflictDoNothing();
 }
 async flush(){const chats=await this.chats.resolve();const rows=await this.db.select().from(sysParam).where(sql`(${sysParam.paramKey} LIKE ${PREFIX+'%'}) AND ((${sysParam.paramValue}::jsonb->>'state'='pending') OR (${sysParam.paramValue}::jsonb->>'state'='failed' AND ${sysParam.paramValue}::jsonb->>'terminal'='unbound_identity' AND (${sysParam.paramValue}::jsonb->>'alert') IS NULL))`).limit(50);
  for(const row of rows){const job=JSON.parse(row.paramValue);if(job.state==='pending'&&job.next>Date.now())continue;const lease=JSON.stringify({...job,state:job.state==='pending'?'sending':job.state,alert:job.state==='failed'?'sending':job.alert,next:Date.now()+120000});const claimed=await this.db.update(sysParam).set({paramValue:lease}).where(and(eq(sysParam.paramKey,row.paramKey),eq(sysParam.paramValue,row.paramValue))).returning({id:sysParam.id});if(!claimed.length)continue;
   try{if(job.state==='failed'){await this.bot.associationCard(chats.debugging,reviewOpsAlertCard(job,'调试'),job.uuid+':alert','chat_id');job.alert='sent';}
    else{let receiver=chats.debugging,type:'chat_id'|'user_id'='chat_id';if(job.kind==='reject'){const [person]=await this.db.select().from(staff).where(eq(staff.id,job.staffId));if(!person?.platformUserId)throw new ReviewNoticeUnboundError('调试服务商未绑定飞书身份');const [id]=await this.auth.getBatchLarkUserIds([person.platformUserId]);if(!id)throw new ReviewNoticeUnboundError('调试服务商飞书身份未匹配');receiver=id;type='user_id';}
    await this.bot.associationCard(receiver,{header:{template:job.kind==='reject'?'orange':'blue',title:{tag:'plain_text',content:job.kind==='reject'?'调试审核未通过，请整改':'调试工单待审核'}},elements:[{tag:'div',text:{tag:'plain_text',content:'工单号：'+job.ticketNo+'\n'+job.title+(job.reason?'\n不通过原因：'+job.reason:'\n请查看完整执行工单并填写审核结果。')}},{tag:'action',actions:[{tag:'button',type:'primary',text:{tag:'plain_text',content:job.kind==='reject'?'查看工单并整改':'查看完整执行工单并审核'},url:'https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/'+(job.kind==='reject'?'delivery/m/work/'+job.id+'?category=debugging&task=debugging':'delivery/debugging-review/'+job.id)}]}]},job.uuid,type);job.state='sent';delete job.error;}
   }catch(e){if(job.state==='failed'){delete job.alert;}
    else{Object.assign(job,decideReviewNoticeFailure(job,e));}}
   await this.db.update(sysParam).set({paramValue:JSON.stringify(job),updatedAt:new Date()}).where(and(eq(sysParam.paramKey,row.paramKey),eq(sysParam.paramValue,lease)));
   await this.db.insert(ticketLog).values({ticketId:job.id,action:'debugging_review_notice',operator:row.createdBy,content:job.state==='failed'?reviewAlertLog(job,'调试'):reviewNoticeLog(job,'调试')});
  }
  await this.db.update(sysParam).set({paramValue:sql`jsonb_set(${sysParam.paramValue}::jsonb,'{state}','"pending"')::text`}).where(sql`${sysParam.paramKey} LIKE ${PREFIX+'%'} AND ${sysParam.paramValue}::jsonb->>'state'='sending' AND (${sysParam.paramValue}::jsonb->>'next')::bigint<${Date.now()}`);
  await this.db.update(sysParam).set({paramValue:sql`(${sysParam.paramValue}::jsonb || '{"alert":null}'::jsonb)::text`}).where(sql`${sysParam.paramKey} LIKE ${PREFIX+'%'} AND ${sysParam.paramValue}::jsonb->>'alert'='sending' AND (${sysParam.paramValue}::jsonb->>'next')::bigint<${Date.now()}`);
 }
}
