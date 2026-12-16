# 01: 服务商确认识别真实绑定身份

**What to build:** 从A5明确账号识别唯一正式人员，使选项、提交、工单本人角色使用相同身份，兼容旧派生ID并重新校验存量联系人。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [x] 已绑定用户不再因A5派生记录丢失账号。
- [x] 同名不同账号不合并；停用、失效来源和冲突明确拒绝。
- [x] 保留唯一账号约束、原确认幂等及现有业务节点。
- [x] 服务真实方法回归覆盖新选项与旧ID提交。

Execution: completed，release7719799987019074492；身份17项及生产真实选项回读通过，见results/verification.md。
