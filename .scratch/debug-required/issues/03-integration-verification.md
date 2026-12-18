# 03 集成回归及发布验证

Status: ready-for-agent
Execution: released-with-production-validation-boundary

**What to build**

用户可在统一页面看到需调试并按完整现场链办理，历史数据兼容，并有可追溯的验收和发布记录。

**Blocked by**

01 调试要求统一来源与执行、02 调试要求所有页面统一。

- [x] 双端类型、lint、来源与任务门禁及相关服务回归通过。
- [x] 实际DOM操作验证新旧需调试及无需调试，覆盖保存、刷新和历史提交。
- [x] 核对最新远端与生产commit，保留并发功能，完成发布并核对finished和error_logs。
- [x] 更新总基线、研发交接、页面流转HTML及在线副本同步状态。
- [x] 清楚记录生产真实定位、收卡和扫码链的实际验证边界。
