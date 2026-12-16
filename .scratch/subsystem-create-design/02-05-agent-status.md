# 历史预览与回填工具开发结果

2026-12-16，票02与05的工具实现及隔离验证完成，未提交、未发布、未做正式回填。

## 实现

- `scripts/subsystem-history.cjs` 提供preview、apply、restore命令。
- `scripts/subsystem-history/core.cjs` 完整分页、唯一原标识及总数校验、确定分类计划、原值保护、断点、回读、幂等、定向恢复及最多100条批处理。
- `scripts/subsystem-history/adapter.cjs` 通过应用SDK读取和只补两个字段，使用正式登录会话调用线上 `/api/delivery-migrated/subsystem-management/history/reservations`，body为recordIds，读取numbers映射，直接复用core代理实际提供的共享编号服务。
- 编号预留走正式线上服务，不通过本机开发数据库分号；同项目同软件不去重，预览不占号。
- 原业务系统名称不修改，ParkCode、有效期、方案和所属项目等全部字段有写前保护，更新请求仅含子系统编号和软件系统。
- 原始备份及逐条计划保存在private目录并被gitignore排除，控制台及可提交摘要没有业务名称明细。

## 验证

- `node --test tests/subsystem-history.test.cjs`，20/20通过。
- 变更脚本及测试Oxlint通过，`git diff --check`通过。
- 覆盖分页漏项和重复、变动总数、未知/歧义分类、项目归属、重名不合并、多方案保留、编号幂等、响应丢失恢复、未写失败重试、读回不可用停批、并发变化不覆盖、恢复冲突和205条三批执行。
- 使用本机真实隔离HTTP服务器验证编号预留路由和请求体，未调用正式预留或正式写入。
- 正式Base SDK完整只读预览成功，41页、20,413条、20,413个唯一原标识，总数与上游一致。新增13字段实际存在。
- 20,365条为可确定计划，48条异常；历史多方案实际为0条。异常为40条空软件、4条其他和4条慧泽云，不猜填。
- 正式SDK batchGet只读回查2条返回2条且原标识一致，businessWrites为0。

摘要见production-preview-summary.json，测试见tests.log。原值备份、逐行计划和异常清单在本树`.scratch/subsystem-create-history/private/production-preview/`，不复制进入Git。

## 正式执行顺序

主会话先集成并部署编号与创建服务，使用本树README命令重新preview得到最新实时备份，再运行apply。每批从线上服务预留编号，SDK读前保护后批量update，只改本计划两个字段，全部回读及断点有记录。部署前不运行apply。

Base没有外部原子条件更新，本工具不声称完全消除最后读取与写入间的外部竞态。它只更新两列、批前核对全部旧字段、写后再核对，发生冲突或未知结果默认停批并保留真实状态。

本工具备份正式Base全字段，保留原record_id和所属项目。外部SQL工单、授权引用不会被工具改写，但单独的SQL关联快照及前后关联总量检查仍由主会话最终联验补证，不把Base备份称为已经备份全部外部引用。

合法已有编号不重编，恢复只清理本批修改字段且核对当前原字段。编号保留账本不删除，不重用已分配的流水。
