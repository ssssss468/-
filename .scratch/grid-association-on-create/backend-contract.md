# 服务端联调契约

2026-12-16，开发中。

- GET project-association/:id 保留原响应，新增 gridPreparation:boolean、projectRecordId:string|null、canAssociateSubsystems:boolean、serviceAddress:string、gridStaffId:string|null。job.state=complete表示项目已保存；gridPreparation任务在项目保存后仍可打开办理子系统。
- GET project-association/:id/projects 保留items:{id,name,address}[]和next，新增suggestions:{id,name,address}[]、suggestedProjectId:string|null。网格任务只返回网格员本人管理网格的项目。地址建议为去空白/标点的完整地址一致匹配，唯一才默认选择；不因行政区相同认作匹配。
- POST project-association/:id/complete 保留projectRecordId/revision。新增可选roles参数在服务端调用处传入，管理员可有痕代办。项目保存后返回success/projectId/revision，重复同项目不重复变更。
- 子系统沿用 GET/PUT /api/delivery-migrated/delivery/tickets/:id/subsystem-association；文档selected/items包含正式parkcode。新网格任务允许本单网格员在construction准备阶段编辑，无需调试转派给本人。
- 正式创建服务复用公开 ProjectAssociationService.authorizeGridTask(id,user,roles)：返回{row,job,gridStaffId}，校验新网格任务、本人/管理员、有效状态。
- 正式创建服务复用公开 ProjectAssociationService.assertGridProject(id,user,roles,project:BaseRow)：校验project所属服务网格的SQL镜像grid.staffId等于本单网格员；返回authorizeGridTask上下文。
- 正式项目创建应以所属服务网格真实Base记录ID为范围，authorizeGridTask返回job.gridStaffId；可以通过公开 ProjectAssociationService.gridReferences(id,user,roles) 获取本人管理的正式Base网格ID列表。

已额外兼容root命名：GET同时返回gridAssociation（同gridPreparation）、projectName、canCreateProject、canCreateSubsystem；projects同时返回uniqueMatch对象或null。公开authorizeGridTask/assertGridProject/gridReferences已实现可供创建服务调用。project-association控制器由本代理独占，请创建代理增加独立Controller，避免同文件并发编辑。

安全复核补充：canAssociateSubsystems/canCreateSubsystem复用SubsystemAssociationService.preparationPermission的真实canEdit（含阶段、执行资料、项目映射和身份），增加subsystemLockedReason。authorizeGridTask拒绝voided/未知状态、终态、待办与工单项目或进度不一致。
