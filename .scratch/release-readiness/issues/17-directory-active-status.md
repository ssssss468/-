# 17 人员和网格启停状态兼容正式目录及存量镜像

**What to build:** 人员非在岗和网格失效状态在正式目录、同步镜像、历史列表及筛选中保持一致，停用记录不再被回退显示为启用。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent
Execution: implemented-verified

- [x] 新同步使用合法disabled，原在岗和有效判定保持。
- [x] 读取兼容旧inactive，停用筛选覆盖两种值，列表总数和分页一致。
- [x] 候选仍仅取active，非在岗账号绑定解除规则保留。
- [x] 五项真实同步、身份、网格和历史读取回归通过。
