# 子系统关联01—03服务端交付记录

日期：2026-12-15。工作目录：`C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-backend/aiservice-src`。

本记录只说明后端工作组实现及隔离验证；未提交、推送、合并或发布，未写生产数据、未发送消息，未操作系统鼠标或焦点。

## 已实现

- 专用 GET/PUT `/api/delivery-migrated/delivery/tickets/:id/subsystem-association`，body 严格限制为 revision/subsystemIds；正式引用为 `base:rec...`，UUID 仅兼容原有关联。
- 候选复用 SubsystemCatalogService 和 BaseRepository，使用真实 Base 项目映射、项目过滤、搜索及游标分页；多项目记录不可关联，演示记录不可关联。
- 服务端管理角色或当前主调试人授权，协助只读、转派后失权、停用身份拒绝；历史调试节点 debugStaffId 空值时回退 handlerStaffId，施工节点不回退施工 handler。
- 调试节点准备期允许非空调整；签到、实际草稿、完成标记、回单、历史执行、终态锁定。预约/出发快照本身不锁定；实质执行前要求非空且可用关联，避免远程先存草稿导致关联死锁。
- 在同一本地事务内以工单行锁与版本/阶段/updatedAt 检查保存关系、状态、revision、审计；事务中重新校验当前负责人和项目映射 source/projectNo，并以共享锁读取项目。审计保留 before/after/revision，增加中文 summary。
- PUT 所有 Base 读取在事务前完成，提交后由已验证 selected/candidate 快照组成响应，避免提交后外部读取失败造成假失败。
- 普通 fields.save 禁止修改关联和数量，移除旧 SQL 数量回写与状态推进；原样保留历史缺项时可以修改其他资料。旧 SQL 新建明确403；评审自动新建改为提示先通过关联区选择正式档案，已有关联幂等返回。
- 工单已选对象按来源分流读取，绝不把 Base ID 送入 SQL UUID 查询。删失/查询失败/移动项目/多项目/变为演示记录均保留 id 与缺项提示，并在实质调试动作和设备/回单校验中拒绝失效对象；旧 UUID 不因 Base 映射冲突而整单读取失败。
- TicketModule 显式导入 ServiceCenterModule，注册 reader/association providers；已有字段服务用 reader 解析已选对象。
- 调试通知复用既有落点与发送策略，仅更新施工期/待关联期文案，未增加发送循环。

## 共享影像接口

模块：`@shared/delivery-source/subsystem-association`。

- `formalPhotoCategories(tags)`：返回 photoCategories/missingFields。
- `subsystemPhotoRules(subsystem)`：返回 rules/errors，PC/H5/服务端均应消费 rules。
- 正式标签仅明确映射：出入口→0，车位引导→1，人行门禁→3；其他标签及空标签显示缺项，不猜分类。
- 多标签以 key 合并，min 取最大、max 取最小、required 取 OR；区间冲突产生 errors。
- 所有来源均继承明确的 missingFields 错误；正常 legacy 档案保持既有产品类型分类。
- DeliverySubsystem 可选扩展：source、sourceParkcode、photoCategories、missingFields。

## 完整修改文件

1. `server/modules/delivery/debug-task-notification.service.ts`
2. `server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts`
3. `server/modules/delivery/legacy/modules/ticket/delivery-fields.controller.ts`
4. `server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts`
5. `server/modules/delivery/legacy/modules/ticket/delivery-subsystem-reader.service.ts`（新增）
6. `server/modules/delivery/legacy/modules/ticket/subsystem-association.service.ts`（新增）
7. `server/modules/delivery/legacy/modules/ticket/review-scenes.service.ts`
8. `server/modules/delivery/legacy/modules/ticket/ticket.module.ts`
9. `shared/delivery-source/api.interface.ts`
10. `shared/delivery-source/delivery-fields.ts`
11. `shared/delivery-source/subsystem-association.ts`（新增）
12. `shared/delivery-source/task-submit-validation.ts`
13. `tests/subsystem-association-backend.test.cjs`（新增）
14. `.scratch/subsystem-association/backend-verification.md`（本记录）

未编辑 client、共享基线或外部 HTML；这些由主会话集成维护。原有 `.scratch/subsystem-association` 规格/派单/任务票不属于本工作组修改集。

## 验证命令与结果

当前终端 `npm` 不在 PATH，使用相同的 Node CLI 直接执行。

```powershell
node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json
node node_modules/oxlint/bin/oxlint . --quiet
node scripts/check-subsystem-source.cjs
node node_modules/@nestjs/cli/bin/nest.js build
node --test tests/subsystem-association-backend.test.cjs tests/subsystem-catalog.test.cjs tests/project-resources.test.cjs
git diff --check
```

- 服务端类型检查通过。
- oxlint 通过，无本次输出错误/告警。
- 来源检查通过。
- Nest/SWC build 成功，编译161个文件。
- 后端新增13组行为/DI测试及原有目录/项目资源9项，共22项通过，0失败。
- diff 空白检查通过；Git 提示现有 autocrlf 将 LF 在未来写回为 CRLF，仅为换行配置提示。

新增测试执行 build 后的真实服务代码，使用可求值实际 Drizzle WHERE 的隔离关系型替身；失败时整体回滚，未调用线上业务写入。覆盖：

- controller GET/PUT 数据行为、项目过滤/搜索/游标、状态推进、重复保存幂等与可读审计；
- 管理/主调试人/协助/陌生人/停用/转派权限；
- 跨项目、多项目、演示、缺项/未知标签、删失、伪造引用、重复、清空；
- 施工/终态/签到/草稿/完成/回单冻结，预约/出发准备期保留；
- 旧版本、阶段竞态、负责人竞态、项目映射竞态、更新冲突；
- 审计失败整体回滚，提交后 Base 故障仍正常成功响应；
- UUID/Base 同单读取、显式阻止 SQL UUID 条件中出现 Base 引用、删失/移项目回显；
- 普通 save 保护与缺项历史无变化时正常编辑；
- 远程未关联前禁止实质草稿、预约后关联再执行成功；
- handler 历史回退与施工节点禁回退；
- 非授权读取不触达 Base，只读人员不查询候选；
- 评审新建分支明确可操作400/已有关联幂等；
- 真实 Nest 容器注入 reader/fields/association；同时核对实际 TicketModule 的 imports/providers 与 ServiceCenterModule 的 exports。

## 集成边界和遗留风险

- 这不是生产完整流程验收：未验证真实 HTTP 登录中间件、真实 PostgreSQL 锁争用/事务驱动、真实发卡、PC/H5页面操作或最终生产回单。主会话另做 UI/真实 Base 只读集成与发布核验。
- 本地数据库事务不能锁定外部 Base。Base 在预校验后即时变化无法跨系统原子化；后续读取和实质调试动作会重新检查当前归属/可用性，并拒绝失效对象。
- 实际历史记录中已经“无关联且存在实质执行资料”的异常单仍受保护，不在本次自动迁移/解锁；需由主会话登记并明确专项修复裁决。
- 04/05数量写入/正式主档创建仍未决；本次不开放，也不造新 SQL 主档。
- 正式空/未知标签保持不可关联，请通过档案治理补齐，不能以默认影像分类绕过。
