# 服务端安全复核

Execution: reviewed-and-fixed-awaiting-integration
Date: 2026-12-16

1. authorizeGridTask原先只检查mode及工单非终态，未拒绝voided/未知待办状态，也未核对已完成待办的正式项目映射。现已修复：仅pending/complete；pending对应pending_project且未落项目，complete须有项目并与正式source一致。历史群/私聊不能仅靠同一施工/调试组合升格创建权限。
2. 施工阶段早期子系统权限已绑定真实sysParam待办mode=grid-preparation及gridStaffId，并仅接受pending/complete；旧任务、voided、未知状态、缺字段及坏JSON均不开放。真实网格员与当前地址匹配再次复核，独立调试转派不会取得施工阶段编辑权。
3. get.canAssociateSubsystems及canCreateSubsystem不再自行猜测阶段，统一调用SubsystemAssociationService.preparationPermission，与原关联GET共同的access/lockedReason/正式项目映射判断完全一致。审批等待期允许准备，实际执行、异常资料、终态或缺依赖关闭；新增subsystemLockedReason。
4. 源码directory.service中真实网格镜像明确gridNo='BASE-'+record_id。生产只读SQL抽样已核实BASE-reczz28efBqq6S2i、BASE-reczz28efBotNolK；另存在手工GRID-202612-001。gridReferences只从真实BASE-rec映射提取正式Base网格ID，手工记录不猜造正式ID。
5. backend-contract中子系统接口纠正为/api/delivery-migrated/delivery/tickets/:id/subsystem-association，符合真实控制器前缀。
6. 多网格项目查询采用服务端OR子条件分别contains单个真实网格ID，不依赖多值contains的交并集歧义；回包再次按正式归属过滤。关联页canComplete同时验证工单仍pending_project，避免终态展示可提交。

## 验证

- 新增4组安全回归后，关联服务及正式子系统服务合计35/35通过。
- Nest编译198文件通过；复核补丁后服务端类型、5文件Oxlint和diff检查通过，35组服务回归重跑全部通过。
- 真实SQL只读抽样：`SELECT grid_no, status FROM dly_service_grid WHERE status='active' LIMIT 3`，无人员字段、无写入、未发通知。
- 未修改正式创建代理文件；创建服务可直接复用本次公开权限方法与preparationPermission。
