# 03 各入口按编号识别同一子系统

**Status:** ready-for-agent

Execution: released-and-verified-with-documented-exceptions

**What to build:** 用户在项目、工单和授权选择中看到同一编号、项目和两级软件，区分相同软件的多条记录，仍可正确选择和打开原档案。

**Blocked by:** 01 创建正式子系统并在目录回读。

- [x] 目录和项目详情、关联候选及已选、PC/H5整单及授权选择统一展示。
- [x] 同项目同软件的两条记录不折叠，能分别搜索、选择并重开。
- [x] 原正式标识继续作引用，不把编号传入record_id或UUID查询。
- [x] 旧记录未分配编号明确待补，不伪造编号或用项目名代替。
- [x] 新单项方案与历史多项原貌都可读，旧名称作为追溯信息保留。
- [x] 保存重开值同源，授权实例与ParkCode回填目标及权限保持。
- [x] 实际组件及目录、项目、关联、授权服务回归覆盖新旧记录和错误重试。

## Comments

本票交付跨入口识别与选择的完整业务行为，不重复创建服务。

## 最终验收

2026-12-16已开发并发布，统一证据见verification.md、publication.md和production-final-verification.json。测试范围和48条历史分类异常按报告保留，不代表真实现场全流程验收。
