# 09 项目关联整单与共同详情字段一致

**What to build:** 项目关联办理页和完成态查看同一工单时，展示与共同详情相同的合同、要求、物料、子系统、当前服务商、清单和交底资料，使用相同状态及空值口径。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent
Execution: implemented-verified

- [x] 复用已授权数据投影及共同只读字段，不借用扩大权限的PC接口。
- [x] 服务等级、施工要求、项目负责人来源与共同详情一致。
- [x] 服务地址后紧随负责人，详情及编辑仍按当前用户决定展示坐标。
- [x] 刷新、完成态、无物料、历史缺值及权限拒绝有相同ID对照。

## Comments

ORD-03、ORD-06共同部分和ORD-07；承接既有工单详情字段一致性专项。
