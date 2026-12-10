# 子系统档案数据源与只读约定

2026-12-10：用户反馈目录仍为空，发现2026-12-09后续提交ff3a439将子系统管理重新接回妙搭SQL表并恢复读写，覆盖了f103740的数据源统一改动。

- 唯一数据源：艾服务Base `BmOzb7BCTaqLOosyCTecMi2Enkh`，子系统表 `tbloAMJfYOKuXrxI`。
- `/delivery/subsystems` 与项目档案子系统页签共用 `SubsystemCatalogService.list`。全局目录使用Base游标分页；项目页通过真实Base项目record_id筛选。
- 子系统归属项目，不直接关联合同；合同通过独立项目—合同关系表关联，子系统页面不展示合同字段。
- 正式目录不显示演示记录，待核实历史记录正常展示。授权有效期缺失时留空；来源ParkCode不当作正式业务ParkCode。
- 子系统目录仅保留查询、重置、刷新、翻页、查看和项目跳转；原管理POST、PUT入口返回403。
- `scripts/build.sh` 首先执行 `scripts/check-subsystem-source.cjs`，防止管理页再次接回另一张SQL表或恢复写入。调整此约定需用户确认后同时修改约定和校验。
- 验证：`node --test tests/subsystem-catalog.test.cjs tests/project-resources.test.cjs`；`node tests/read-base-subsystems.cjs`（真实Base只读查询，不写数据）。

本约定覆盖上述两个档案浏览入口。交付工单内部其他业务写入流程不在本次改动范围。
