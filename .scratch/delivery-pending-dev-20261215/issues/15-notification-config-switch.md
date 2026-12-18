# 15: 通知服务切换配置来源

**What to build:** 交付配置生效：审核卡实际推送到配置中的群，环境切换不再改代码，同时保持现有线上推送行为不中断。

**Blocked by:** 14 审核群配置项定义与读取

**Status:** ready-for-agent

- [ ] 审核卡接收群取自配置而非硬编码常量
- [ ] 未改配置时线上推送到原审核群，行为不变
- [ ] 显式指定测试群时卡片只发测试群

## Comments

- 2026-12-15 已实现：施工/调试两个审核通知服务的推送接收方与 requireReviewer 权限校验全部改走 ReviewChatConfigService.resolve()，不再用模块级常量；每轮 flush 只读一次配置；校验脚本 check-review-notice-changes.cjs 源码级接线检查 PASS，提交 0de54a0。待主会话合并发布。
