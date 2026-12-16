# 28: 最新读取失败后清除旧派单和转派操作

**What to build:** 用户的派单或转派资料最新读取失败后，页面立即停止展示旧姓名、旧候选和可操作按钮；读取恢复后重新显示可信资料。对应页面复验失败QA-DELIVERY-01，延续09的权限边界。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent
Execution: released-356e3f2-dom-retested-production-failure-recovery-pending

- [x] 先成功读取，再令同一子请求403，重新读取后不保留旧候选、旧资料与转派按钮。
- [x] 协助派单请求失败后只展示读取错误，移除旧姓名和提交/补发操作。
- [x] 恢复成功读取后恢复对应操作，故障期间不产生提交请求，服务端权限校验保持。
- [x] 实际主集成源码通过客户端类型/lint，移除夹具补丁覆盖后重跑成功读→403→恢复。
- [ ] 真实角色/生产环境复验通过。

## Comments

2026-12-16：按用户自主修复约定，页面模拟复现React Query保留旧data导致操作残留；to-spec需求为“最新读取失败立即停止展示旧操作”，最高验证入口为实际子面板成功读→403→恢复。to-tickets拆为一条独立纵向切片，无前置依赖；派给delivery组完成两组件门禁及DOM复验。主会话已集成两行窄修复，报告见results/delivery-ui-final.md，保留补丁便于审查。实际root源码移除overlay后定向DOM复验通过：失败期间POST为0，旧人/候选/按钮全部清除，恢复成功读取后面板恢复。HTTP边界为受控夹具，未冒充生产身份与通知验收。
