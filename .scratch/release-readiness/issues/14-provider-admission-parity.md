# 14 服务商准入状态在正式目录和历史镜像保持一致

**What to build:** 正式已准入和暂停合作在旧列表及候选保持真实含义，兼容已保存的旧状态，停用筛选在分页前执行。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent
Execution: implemented-verified

- [x] 新同步保存共享枚举认可的准入和启停值。
- [x] 存量admitted正确显示已准入，suspended及eliminated不丢失含义。
- [x] disabled筛选包含旧inactive，候选只返回active。
- [x] 实际同步、重复同步、读取、筛选、计数与分页三项回归通过。
