# 17: 未绑定兜底渠道与日志标记

**What to build:** 交付可感知的兜底：未绑定身份时通过群内提醒或日志标记让运维知道谁没收到，且卡片文案不暴露内部标识。

**Blocked by:** 16 未绑定飞书身份检测与有限重试

**Status:** ready-for-agent

- [ ] 兜底渠道可触达运维并有发送记录
- [ ] 日志标明失败原因与受影响工单
- [ ] 对外文案不暴露平台内部标识

## Comments

- 2026-12-15 已实现：未绑定飞书身份终止的通知（terminal=unbound_identity 且无 alert 标记）进 flush 队列，向审核群推红色运维提醒卡（工单号+标题+原因+人工补发指引，不暴露 uuid/platformUserId/staffId）；仅推送一次（alert 标记防重），alert=sending 超 120s 自动重置防卡死；发送结果写工单日志（reviewAlertLog 文案）；施工/调试两服务同构实现，校验脚本 PASS，提交 0de54a0。待主会话合并发布。
