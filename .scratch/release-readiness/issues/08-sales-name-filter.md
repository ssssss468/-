# 08 ERP销售姓名筛选命中实际工单

**What to build:** 工单只有ERP销售姓名而无平台账号ID时，按销售姓名查询仍能命中，与列表和详情展示一致。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent
Execution: implemented-verified

- [x] 姓名来源覆盖当前工单保存值、合同来源及已有平台账号显示。
- [x] 保留旧salesUserId筛选兼容，姓名筛选为服务端分页前过滤。
- [x] 无平台ID、同名不同ID、空姓名与组合条件有真实服务查询回归。

## Comments

ORD-02。
