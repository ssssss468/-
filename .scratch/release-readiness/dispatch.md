# 正式派单

用户本次要求完成开发及测试，总基线已有自主确认常规测试入口、粒度和补票的授权。采用真实页面与业务服务的最高可行切面，票的依赖只记录真正门槛。

| 票 | 交付行为 | 依赖 | 执行方 | 独立树 |
| --- | --- | --- | --- | --- |
| 01 | 正式卡片、列表与旧链接选择同一任务 | 无 | audit_execution | ais-readiness-execution |
| 02 | 验收草稿和部分上传失败恢复 | 无 | audit_execution | ais-readiness-execution |
| 03 | 固定客户二维码就绪状态 | 无 | audit_execution | ais-readiness-execution |
| 04 | 授权类型、日期与撤回筛选 | 无 | audit_catalog_license | ais-readiness-license |
| 05 | 授权请求顺序复现及修复 | 无 | audit_catalog_license | ais-readiness-license |
| 06 | 禁用档案选择器保护 | 无 | 主会话 | ais-release-readiness |
| 07 | 手机建单保留所选SLA | 无 | audit_order_fields | ais-readiness-order-fields |
| 08 | 销售姓名筛选命中实际来源 | 无 | audit_order_fields | ais-readiness-order-fields |
| 09 | 项目关联整单共同字段一致 | 无 | audit_order_fields | ais-readiness-order-fields |
| 10 | 本人及协助详情共同字段补齐 | 无 | audit_order_fields | ais-readiness-order-fields |
| 11 | 首页详情字段及有效资料链接 | 无 | audit_order_fields | ais-readiness-order-fields |
| 12 | 全量矩阵、联合验收及上线风险结论 | 所有确证修复票 | 主会话 | ais-release-readiness |
| 13 | 历史网格复用正式目录及只读保护 | 无 | 主会话 | ais-release-readiness |
| 14 | 服务商准入及旧启停状态兼容 | 无 | audit_catalog_license | ais-readiness-license |
| 15 | 历史服务商/人员Base镜像写保护及正式入口 | 无 | audit_catalog_license | ais-readiness-license |
| 16 | 软件授权事务锁结果兼容生产驱动 | 无 | 主会话 | ais-release-readiness |
| 17 | 人员及网格旧启停状态兼容 | 无 | audit_catalog_license | ais-readiness-license |
| 18 | 工单内新建子系统复用最新正式创建模型 | 无 | audit_catalog_license | ais-readiness-subsystem-parity |
| 19 | 授权操作响应后保持当前分页与筛选 | 无 | audit_execution | 主集成树限定文件 |

各开发树以4730e05为共同基点。原生代理继承本会话模型，未指定或冒称其他模型。子代理只交付工作区改动及测试证据，主会话审查、提交、合并和发布。

01—03执行树已前移最新ea52049。03二维码就绪反馈使用并发客户评价已发布实现，本批不重复改写。07—11采用三方增量合并，保持手机字段精简、正式子系统编号与软件系统模板。独立审查增加的人员状态缺口进入17，最新坐标和空字段规则按已批准规格同步。

执行代理不改工作区共享基线和其他代理文件，不自行生产写入或发卡。接口和共同契约变化由主会话核对组合消费者。新发现继续按同样方式补票。
