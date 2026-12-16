# 网格关联服务端实施与验证

Execution: implemented-awaiting-integration
Date: 2026-12-16

## 交付

- 新建需施工需调试工单的关联queue保存`mode=grid-preparation`，按本单真实四级地址网格员正式平台身份解析飞书user_id发送个人卡片；旧场景和历史群/私聊任务不迁移。
- 失败有持久状态/原因/重试，卡片明确无需等待施工派单，包含保存的服务地址及项目/子系统关联按钮。
- 网格任务的个人权限与旧群成员权限隔离，正式人员停用/地址网格变更阻断后续保存，管理员代办仍受本单网格项目范围约束。
- 项目列表先限制本人负责的正式网格，再服务端过滤结果，排除演示和多网格异常项目；支持搜索、分页、去空白标点的完整地址唯一/多匹配建议。仅默认建议，不自动写项目。
- 保存项目复核正式对象和本人网格；版本冲突、同项目重复保存幂等、原调试角色和资料保留。
- 项目保存后的网格任务不会因主状态进入施工而作废，关联页继续提供子系统入口；完成卡明确可继续关联子系统。
- 本单网格员（不依赖调试人员是否转派）可在施工准备/执行/待审核阶段选择本项目正式子系统。保留正式归属/分类校验和既有执行资料冻结；保存保留施工status/currentNode/handler，审批调试门禁不提前放行。
- 已关联子系统及正式ParkCode沿用原canonical reader响应，不新增SQL子系统主档或伪造编码。

## 前端和创建服务契约

详见同目录backend-contract.md。

- get同时提供gridPreparation/gridAssociation、projectRecordId/projectName、gridStaffId、serviceAddress、canAssociateSubsystems/canCreateProject/canCreateSubsystem。
- projects提供原items/next及suggestions、suggestedProjectId、uniqueMatch。
- 公开authorizeGridTask(id,user,roles)、gridReferences(id,user,roles)、assertGridProject(id,user,roles,project)供创建服务复用；均已实现。
- 子系统沿用原GET/PUT tickets/:id/subsystem-association，避免另建一套关联保存。

## 验证

- Nest/SWC编译198文件通过。
- `node --test tests/delivery-project-association.test.cjs tests/subsystem-association-backend.test.cjs`：安全复核后35/35通过，包含新任务限定、作废/终态/映射、早期办理与权限投影一致性，原施工场景预期按用户新规则调整。
- 服务端类型检查通过。
- 本次修改5个源码/测试文件Oxlint通过，diff空白检查通过。
- 隔离测试使用真实服务/控制器及Drizzle条件，Base与飞书为明确替身，不代表真实个人收卡、正式Base建档或跨账号接力通过。

## 集成关注

- 根会话负责UI、正式项目/子系统创建及完整DOM验收。
- 创建服务除调用任务身份/网格校验外，子系统创建宜复用关联get.canEdit校验，避免实际调试已开始后仍创建不再可关联的对象。
- 个人卡片发送getBatchLarkUserIds返回为空时留失败，不能退回全局群视为成功。
- 本代理未提交、未发布、未操作真实生产工单或发通知。
- 安全复核与真实网格编号只读证据见backend-security-review.md；canAssociateSubsystems/canCreateSubsystem已改为真实准备权限投影，创建代理可直接使用preparationPermission。
