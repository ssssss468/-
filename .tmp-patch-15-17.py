# -*- coding: utf-8 -*-
"""改造两个审核通知服务（工单 15 配置化 + 17 未绑定兜底运维提醒）。"""
import io

# ============ 1. 策略文件追加运维提醒卡与日志文案（17） ============
p = 'server/modules/delivery/legacy/modules/ticket/review-notice-policy.ts'
s = io.open(p, encoding='utf-8').read()
addition = r'''

/** 未绑定身份终止后向审核群推送的运维提醒卡；文案只含工单号与标题，不暴露平台内部标识（工单 17）。 */
export function reviewOpsAlertCard(
  job: { ticketNo?: string; title?: string; error?: string },
  label: string,
): {
  header: { template: string; title: { tag: string; content: string } };
  elements: { tag: string; text: { tag: string; content: string } }[];
} {
  return {
    header: { template: 'red', title: { tag: 'plain_text', content: label + '审核通知无法送达，请处理' } },
    elements: [
      {
        tag: 'div',
        text: {
          tag: 'plain_text',
          content:
            '工单号：' + (job.ticketNo ?? '-') + '\n' +
            (job.title ?? '') + '\n' +
            '原因：' + (job.error ?? '接收人未绑定飞书身份') + '\n' +
            '请为该服务商绑定飞书身份后人工补发审核通知。',
        },
      },
    ],
  };
}

/** 运维提醒发送结果的工单日志文案。 */
export function reviewAlertLog(job: { alert?: string }, label: string): string {
  return job.alert === 'sent'
    ? label + '审核通知已终止：运维提醒已推送到审核群'
    : label + '审核通知已终止：运维提醒推送失败，稍后自动重试';
}
'''
s = s.rstrip('\n') + addition
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('1. policy 已追加 reviewOpsAlertCard / reviewAlertLog')

# ============ 2. 调试通知服务改造（15 配置化 + 17 运维提醒） ============
p = 'server/modules/delivery/legacy/modules/ticket/debugging-review-notifications.service.ts'
s = io.open(p, encoding='utf-8').read()
def rep(a, c):
    global s
    n = s.count(a)
    assert n == 1, (p, a[:70], n)
    s = s.replace(a, c)

rep("import {ReviewNoticeUnboundError,decideReviewNoticeFailure,reviewNoticeLog} from './review-notice-policy';",
    "import {ReviewNoticeUnboundError,decideReviewNoticeFailure,reviewNoticeLog,reviewOpsAlertCard,reviewAlertLog} from './review-notice-policy';\n"
    "import {ReviewChatConfigService} from './review-chat-config.service';")
rep("export const DEBUG_REVIEW_CHAT=DEFAULT_REVIEW_CHATS.debugging;",
    "/** 默认调试审核群（配置缺失/读取失败时的回退值；运行时一律走 ReviewChatConfigService.resolve()）。 */\n"
    "export const DEBUG_REVIEW_CHAT=DEFAULT_REVIEW_CHATS.debugging;")
rep("constructor(@Inject(DRIZZLE_DATABASE)private db:PostgresJsDatabase,private bot:DeliveryBotService,private auth:AuthNPaasService){}",
    "constructor(@Inject(DRIZZLE_DATABASE)private db:PostgresJsDatabase,private bot:DeliveryBotService,private auth:AuthNPaasService,private chats:ReviewChatConfigService){}")
rep("async requireReviewer(user:string){const [id]=await this.auth.getBatchLarkUserIds([user]);if(!id||!await this.bot.groupMember(DEBUG_REVIEW_CHAT,id))throw new ForbiddenException('仅调试审核群成员可审核本工单');}",
    "async requireReviewer(user:string){const [id]=await this.auth.getBatchLarkUserIds([user]);const chats=await this.chats.resolve();if(!id||!await this.bot.groupMember(chats.debugging,id))throw new ForbiddenException('仅调试审核群成员可审核本工单');}")
rep("async flush(){const rows=await this.db.select().from(sysParam).where(sql`" + "${sysParam.paramKey} LIKE ${PREFIX+'%'} AND ${sysParam.paramValue}::jsonb->>'state'='pending'`" + ").limit(50);",
    "async flush(){const chats=await this.chats.resolve();"
    "const rows=await this.db.select().from(sysParam).where(sql`"
    "(${sysParam.paramKey} LIKE ${PREFIX+'%'}) AND ((${sysParam.paramValue}::jsonb->>'state'='pending') OR "
    "(${sysParam.paramValue}::jsonb->>'state'='failed' AND ${sysParam.paramValue}::jsonb->>'terminal'='unbound_identity' AND (${sysParam.paramValue}::jsonb->>'alert') IS NULL))`"
    ").limit(50);")
rep("if(job.next>Date.now())continue;const lease=JSON.stringify({...job,state:'sending',next:Date.now()+120000});",
    "if(job.state==='pending'&&job.next>Date.now())continue;"
    "const lease=JSON.stringify({...job,state:job.state==='pending'?'sending':job.state,alert:job.state==='failed'?'sending':job.alert,next:Date.now()+120000});")
rep("try{let receiver=DEBUG_REVIEW_CHAT,type:'chat_id'|'user_id'='chat_id';",
    "try{if(job.state==='failed'){await this.bot.associationCard(chats.debugging,reviewOpsAlertCard(job,'调试'),job.uuid+':alert','chat_id');job.alert='sent';}\n"
    "    else{let receiver=chats.debugging,type:'chat_id'|'user_id'='chat_id';")
rep("job.uuid,type);job.state='sent';delete job.error;",
    "job.uuid,type);job.state='sent';delete job.error;}")
rep("}catch(e){Object.assign(job,decideReviewNoticeFailure(job,e));}",
    "}catch(e){if(job.state==='failed'){delete job.alert;}\n"
    "    else{Object.assign(job,decideReviewNoticeFailure(job,e));}}")
rep("content:reviewNoticeLog(job,'调试')});",
    "content:job.state==='failed'?reviewAlertLog(job,'调试'):reviewNoticeLog(job,'调试')});")
# 尾部：sending 租约重置之外，追加 alert=sending 超时重置
old_tail = ("await this.db.update(sysParam).set({paramValue:sql`jsonb_set(${sysParam.paramValue}::jsonb,'{state}','\"pending\"')::text`})"
            ".where(sql`${sysParam.paramKey} LIKE ${PREFIX+'%'} AND ${sysParam.paramValue}::jsonb->>'state'='sending' "
            "AND (${sysParam.paramValue}::jsonb->>'next')::bigint<${Date.now()}`);")
new_tail = (old_tail + "\n"
            "  await this.db.update(sysParam).set({paramValue:sql`(${sysParam.paramValue}::jsonb || '{\"alert\":null}'::jsonb)::text`})"
            ".where(sql`${sysParam.paramKey} LIKE ${PREFIX+'%'} AND ${sysParam.paramValue}::jsonb->>'alert'='sending' "
            "AND (${sysParam.paramValue}::jsonb->>'next')::bigint<${Date.now()}`);")
rep(old_tail, new_tail)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('2. debugging service 已改造')

# ============ 3. 施工服务对照修正 ============
p = 'server/modules/delivery/legacy/modules/ticket/construction-review-notifications.service.ts'
s = io.open(p, encoding='utf-8').read()
def repc(a, c):
    global s
    n = s.count(a)
    assert n == 1, (p, a[:70], n)
    s = s.replace(a, c)

repc("import {ReviewNoticeUnboundError,decideReviewNoticeFailure,reviewNoticeLog,reviewOpsAlertCard} from './review-notice-policy';",
     "import {ReviewNoticeUnboundError,decideReviewNoticeFailure,reviewNoticeLog,reviewOpsAlertCard,reviewAlertLog} from './review-notice-policy';")
# flush 查询条件补 terminal 限定（此前编辑漏了）
repc(" OR (${sysParam.paramValue}::jsonb->>'state'='failed' AND (${sysParam.paramValue}::jsonb->>'alert') IS NULL))`,",
     " OR (${sysParam.paramValue}::jsonb->>'state'='failed' AND ${sysParam.paramValue}::jsonb->>'terminal'='unbound_identity' AND (${sysParam.paramValue}::jsonb->>'alert') IS NULL))`,")
# 日志文案区分运维提醒
repc("content:reviewNoticeLog(job,'施工')});",
     "content:job.state==='failed'?reviewAlertLog(job,'施工'):reviewNoticeLog(job,'施工')});")
# catch 分支：failed 态是运维提醒失败，清 alert 走重试；pending 态才是正常发送失败
repc("}catch(e){Object.assign(job,decideReviewNoticeFailure(job,e));}",
     "}catch(e){if(job.state==='failed'){delete job.alert;}\n"
     "    else{Object.assign(job,decideReviewNoticeFailure(job,e));}}")
# 尾部 alert=sending 超时重置
con_tail = ("await this.db.update(sysParam).set({paramValue:sql`jsonb_set(${sysParam.paramValue}::jsonb,'{state}','\"pending\"')::text`})"
            ".where(sql`${sysParam.paramKey} LIKE ${PREFIX+'%'} AND ${sysParam.paramValue}::jsonb->>'state'='sending' "
            "AND (${sysParam.paramValue}::jsonb->>'next')::bigint<${Date.now()}`);")
con_new_tail = (con_tail + "\n"
                "  await this.db.update(sysParam).set({paramValue:sql`(${sysParam.paramValue}::jsonb || '{\"alert\":null}'::jsonb)::text`})"
                ".where(sql`${sysParam.paramKey} LIKE ${PREFIX+'%'} AND ${sysParam.paramValue}::jsonb->>'alert'='sending' "
                "AND (${sysParam.paramValue}::jsonb->>'next')::bigint<${Date.now()}`);")
repc(con_tail, con_new_tail)
io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('3. construction service 已对齐')

# ============ 4. 施工服务 try 块闭合校验 ============
s = io.open('server/modules/delivery/legacy/modules/ticket/construction-review-notifications.service.ts', encoding='utf-8').read()
i = s.find('try{if(job.state===')
assert i >= 0
seg = s[i:i+900]
assert "job.state='sent';delete job.error;}" in seg, 'try 块未正确闭合: ' + seg[:160]
print('4. construction try 块闭合正常')
print('ALL PATCHED')
