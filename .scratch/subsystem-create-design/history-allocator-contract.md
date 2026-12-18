# 历史工具编号分配契约

历史代理实现脚本提供 `reserveNumber({requestKey, recordId, month})` 适配入口，必须调用创建服务共用的持久化分配器，禁止本地计数。

- requestKey 固定为 `subsystem-history:<Base record_id>`，跨计划重跑稳定。
- recordId 是正式Base记录原标识。
- month 使用本批执行时的Asia/Shanghai年月，仅首次分配生效。
- 返回已持久化的 `SYS-YYYYMM-NNNNNN` 字符串；重复请求返回同号。
- 历史工具不更改旧业务系统名称。

已接入core实际实现的正式HTTP接口 `/api/delivery-migrated/subsystem-management/history/reservations`，body为 `{recordIds}`，读取 `{numbers}`。调用使用正式应用cookie会话并受现有管理角色保护；服务端实际使用history加record_id作为持久化分配键。最多100条一批预留，批量SDK回读和更新，绝不走本机开发数据库分号。

字段patch只允许子系统编号、软件系统。工具写前重读原记录并比较所有受保护原字段，写后回读，不声称拥有Base外部原子CAS。

开发中的历史工具位于history工作树`scripts/subsystem-history/`，未执行正式写入。

工具与20项隔离测试完成，结果为history工作树`.scratch/subsystem-create-history/result.md`。正式只读预览41页20,413条及逐ID检查通过，20,365条确定项、48条异常，完整备份和计划位于该树private/production-preview目录并排除Git。未正式预留编号、未写正式记录。父会话部署后重跑preview再apply。
