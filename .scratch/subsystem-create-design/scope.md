# 代码基点与验证先例

2026-12-16。代码位置集中在本核查清单，正式规格和任务正文避免绑定具体文件。

- 已fetch，main cb931cb377ed23f0f9e09179845d778271c9aedb，sprint/default 48cb94f9750e28791628b707d1a020ce17feaf07。
- 最新finished release7719856740485991692，部署3b0e6291060c99ec43366a7b624e04b60ec694d8。
- 独立树C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-create-design/aiservice-src；Desktop挂载失败，已在共享索引保留路径。
- 本地跟踪器及标签取自当前工作区主仓库docs/agents/issue-tracker.md与triage-labels.md。

| 范围 | 代码及先例 |
| --- | --- |
| 管理页面及接口 | SubsystemsPage.tsx；subsystem.controller.ts |
| 正式字段与来源 | project-resource-values.ts；subsystem-catalog.service.ts；base.repository.ts |
| 关联与模板 | delivery-subsystem-reader.service.ts；subsystem-association.ts；debug-photo-rules.ts |
| 调试消费 | DebuggingExecutionPanel.tsx；task-submit-validation.ts；debugging-execution.service.ts |
| 来源保护 | docs/subsystem-catalog.md；scripts/check-subsystem-source.cjs |
| 旧字典 | shared/delivery-source/subsystem-rules.ts，仅复用已确认分类，不复用旧UUID合同及名称创建schema |
| 测试 | subsystem-catalog.test.cjs；project-resources.test.cjs；subsystem-association-backend.test.cjs；subsystem-association-consumer.test.cjs；license-parkcode-backfill.test.cjs；debug-approval-readiness-integration.test.cjs |

共享访谈及历史审计在D:/workbuddy数据/艾服务开发/.workbuddy/tasks/subsystem-create-design/。聚合不是逐ID完整备份，本轮不重复扫描生产。

并行专项在C:/Users/AZP-G0568/.codex/worktrees/ais-grid-association-on-create/aiservice-src/.scratch/grid-association-on-create/，其06票负责任务内正式创建及关联，本批提供共用模型，不能复制另一套主档写入。

本轮无业务代码、底表字段、正式数据、推送或发布变化。
