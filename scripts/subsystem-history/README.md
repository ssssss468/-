# 子系统历史整理工具

工具只补正式子系统编号和软件系统。原记录ID、业务系统名称、项目、解决方案、ParkCode和授权有效期均保留；同项目同软件记录不合并。

`preview` 完整读取正式记录，校验游标、总数和唯一原标识，生成原值备份、逐行计划和异常清单。预览不分配编号，不写正式业务。

```powershell
node scripts/subsystem-history.cjs preview --env=D:/workbuddy数据/艾服务开发/aiservice-src/.env.local --out-dir=.scratch/subsystem-create-history/private/production-preview
```

输出的snapshot.json和plan.json包含原档案资料，应只保存在本地受控目录，默认私有目录不进入Git。控制台只输出数量、结构和摘要。

部署创建服务后，`apply` 使用当前正式应用登录会话向受保护的历史编号预留接口请求共享流水。它与创建共用持久化编号服务，不使用本机开发数据库或文件计数。按每批最多100条预留和写入，原记录ID使分号请求跨批次稳定。

```powershell
node scripts/subsystem-history.cjs apply --env=D:/workbuddy数据/艾服务开发/aiservice-src/.env.local --plan=.scratch/subsystem-create-history/private/production-preview/plan.json --journal=.scratch/subsystem-create-history/private/production-preview/journal.json --session=C:/Users/AZP-G0568/.pw-browser/aiservice-session.json
```

执行前重新核对原字段，分配后再回读，保存pending断点后才更新这两个字段，写后逐条核对。原值改变的记录跳过并报告冲突。返回丢失但回读目标值一致时记recovered，不重复写入。服务、编号或回读失败保留断点，未知结果默认停止后续批次；重跑同一命令继续核对。

Base没有提供针对外部人工修改的原子条件更新，本工具不能承诺消除最后一次读取与写入间的外部竞态。写入仅包含两个新增字段，批前保护复核和写后回读用于发现并保留冲突，不修改其他字段。

`restore` 只恢复本批实际写入的两个字段，前提是当前原字段及本批写后值仍一致。恢复不删除已分配流水或重用编号，不能覆盖之后的人工更新。

```powershell
node scripts/subsystem-history.cjs restore --env=D:/workbuddy数据/艾服务开发/aiservice-src/.env.local --plan=.scratch/subsystem-create-history/private/production-preview/plan.json --journal=.scratch/subsystem-create-history/private/production-preview/journal.json --session=C:/Users/AZP-G0568/.pw-browser/aiservice-session.json
```

应用字段部署、正式预览及执行顺序由联合验收票统一安排。工具开发或隔离通过不等于已执行正式历史整理。
