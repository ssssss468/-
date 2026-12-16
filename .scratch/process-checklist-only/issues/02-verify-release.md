# 02 过程清单规则集成验收

Status: ready-for-agent
Execution: released-with-production-readonly-verification

**What to build**

以真实服务及页面操作验证只按清单填写的行为，发布后核对线上资源与数据读取，并记录完整边界。

**Blocked by**

01 施工过程只填写清单要求。

- [x] 真实服务覆盖有项目、无项目、错误清单及旧数据。
- [x] 实际DOM检查无固定输入、上传暂存刷新、缺项跳转及只读。
- [x] 双端类型、lint、构建、来源门禁和相关回归通过。
- [x] 合入最新远端并核对生产基点和完整增量，正式发布并确认finished及错误日志。
- [x] 总基线、仓库交接、外部HTML和在线副本同步状态留痕。
