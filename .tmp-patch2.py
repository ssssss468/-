# -*- coding: utf-8 -*-
"""施工通知服务补齐 15+17 改造（第二步补丁，按当前实际内容精确匹配）。"""
import io

p = 'server/modules/delivery/legacy/modules/ticket/construction-review-notifications.service.ts'
s = io.open(p, encoding='utf-8').read()

def rep(a, c):
    global s
    n = s.count(a)
    assert n == 1, (a[:70], n)
    s = s.replace(a, c)

# 1. import 补 reviewAlertLog
rep("import {ReviewNoticeUnboundError,decideReviewNoticeFailure,reviewNoticeLog,reviewOpsAlertCard} from './review-notice-policy';",
    "import {ReviewNoticeUnboundError,decideReviewNoticeFailure,reviewNoticeLog,reviewOpsAlertCard,reviewAlertLog} from './review-notice-policy';")

# 2. flush 查询条件：failed 态限定 terminal=unbound_identity（运维提醒只针对未绑定身份）
rep(" OR (${sysParam.paramValue}::jsonb->>'state'='failed' AND (${sysParam.paramValue}::jsonb->>'alert') IS NULL))`,",
    " OR (${sysParam.paramValue}::jsonb->>'state'='failed' AND ${sysParam.paramValue}::jsonb->>'terminal'='unbound_identity' AND (${sysParam.paramValue}::jsonb->>'alert') IS NULL))`,")

# 3. catch 分支：failed 态=运维提醒失败→清 alert 等重试；pending/sending 态=正常发送失败→走失败策略
rep("}catch(e){Object.assign(job,decideReviewNoticeFailure(job,e));}",
    "}catch(e){if(job.state==='failed'){delete job.alert;}\n"
    "    else{Object.assign(job,decideReviewNoticeFailure(job,e));}}")

# 4. 日志文案：failed 态写运维提醒结果
rep("content:reviewNoticeLog(job,'施工')});",
    "content:job.state==='failed'?reviewAlertLog(job,'施工'):reviewNoticeLog(job,'施工')});")

# 5. 尾部补 alert=sending 超时重置（挂在 state=sending 重置之后）
old_tail = ("await this.db.update(sysParam).set({paramValue:sql`jsonb_set(${sysParam.paramValue}::jsonb,'{state}','\"pending\"')::text`})"
            ".where(sql`${sysParam.paramKey} LIKE ${PREFIX+'%'} AND ${sysParam.paramValue}::jsonb->>'state'='sending' "
            "AND (${sysParam.paramValue}::jsonb->>'next')::bigint<${Date.now()}`);")
new_tail = (old_tail + "\n"
            "  await this.db.update(sysParam).set({paramValue:sql`(${sysParam.paramValue}::jsonb || '{\"alert\":null}'::jsonb)::text`})"
            ".where(sql`${sysParam.paramKey} LIKE ${PREFIX+'%'} AND ${sysParam.paramValue}::jsonb->>'alert'='sending' "
            "AND (${sysParam.paramValue}::jsonb->>'next')::bigint<${Date.now()}`);")
rep(old_tail, new_tail)

io.open(p, 'w', encoding='utf-8', newline='').write(s)
print('construction service 补齐完成')

# ---- 校验 ----
s = io.open(p, encoding='utf-8').read()
checks = [
  "reviewAlertLog} from './review-notice-policy'",
  "terminal'='unbound_identity'",
  "if(job.state==='failed'){delete job.alert;}",
  "job.state==='failed'?reviewAlertLog(job,'施工')",
  '"alert":null',
  "else{let receiver=chats.construction",
  "job.state='sent';delete job.error;}",
]
missing = [c for c in checks if c not in s]
print('缺失项:', missing or '无')
assert not missing
