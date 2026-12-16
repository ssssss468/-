# 02 输出历史规范化预览与异常清单

**Status:** ready-for-agent

Execution: released-and-verified-with-documented-exceptions

**What to build:** 维护人通过只读命令取得全量历史档案的完整性报告、编号及软件系统补齐计划、原值备份和异常清单，不改变正式数据。

**Blocked by:** None (can start immediately).

- [x] 分页读至结束，核对唯一原标识、总数和遗漏，不用旧聚合替代预检。
- [x] 输出逐条原值、拟变字段和原因，预览编号为待分配，执行时真实占号写回报告。
- [x] 按明确软件类型映射，空值、其他、歧义别名、缺项目、多项目和矛盾分类列异常。
- [x] 保留同项目同软件全部记录及多方案原值，列在办工单和快照影响。
- [x] 备份原名称、方案、编码、有效期、原标识及工单授权引用。
- [x] 实际只读命令验证漏页、重复ID、异常和统计加总一致。

## Comments

本票可与创建开发并行，不等待新增字段，也不执行历史写入。

## 最终验收

2026-12-16已开发并发布，统一证据见verification.md、publication.md和production-final-verification.json。测试范围和48条历史分类异常按报告保留，不代表真实现场全流程验收。
