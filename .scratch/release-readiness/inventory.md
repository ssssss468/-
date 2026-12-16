# 全模块与入口盘点

当前已登记 43 条静态路由定义与 17 个核查域，动态目录按权限和实体展开。

| 功能域 | 负责人 | 入口 | 状态 |
| --- | --- | --- | --- |
| 项目档案与关系 | audit_catalog_license | /projects、/projects/:id、/delivery/projects/:id | 已核查，结果及边界见coverage |
| 子系统正式目录与工单关联 | audit_catalog_license | /delivery/subsystems、项目子系统页签、工单子系统面板 | 已核查，结果及边界见coverage |
| ERP合同与交付建单 | audit_order_fields | /delivery/tickets/delivery、/delivery/m/home、ERP合同查选与ensure | 已核查，结果及边界见coverage |
| 交付列表与整单详情 | audit_order_fields | /delivery/tickets/:id、/delivery/m/home、/delivery/associate/:id | 已核查，结果及边界见coverage |
| 项目与网格早期关联 | audit_order_fields | /delivery/associate/:id、关联卡片、关联完成态 | 已核查，结果及边界见coverage |
| 服务商指派与转派协助 | audit_order_fields | /delivery/provider-assignment/:id、/delivery/debugging-transfer/:id/:requestId、/delivery/debugging-assist/:id/:requestId | 已核查，结果及边界见coverage |
| 施工执行与审核 | audit_execution | /delivery/m/work/:id、/delivery/m/tickets/:id、/delivery/construction-review/:id、PC轨迹 | 已核查，结果及边界见coverage |
| 调试准备执行与审核 | audit_execution | /delivery/m/work/:id、/delivery/m/tickets/:id、/delivery/debugging-review/:id、PC轨迹 | 已核查，结果及边界见coverage |
| 交付验收与客户评价 | audit_execution | /delivery/construction-acceptance/:id/:token、/delivery/m/debugging-acceptance/:id/:token、H5验收任务、PC验收任务 | 已核查，结果及边界见coverage |
| 软件授权申请审批与编码 | audit_catalog_license | /delivery/licenses、项目子系统授权入口、审批回调与补偿 | 已核查，结果及边界见coverage |
| 服务条款与批次责任 | audit_catalog_license | /responsibilities、项目服务责任页签、关联合同责任 | 已核查，结果及边界见coverage |
| 基础档案与历史档案 | root | /directory/:entity、/directory/:entity/:id、/directory/providers/:id、/delivery/archives、/directory/grids | 已核查，结果及边界见coverage |
| 导航身份权限与系统配置 | root | /permissions、/delivery/association-settings、导航、员工身份与角色 | 已核查，结果及边界见coverage |
| 已有售后与员工工作台 | root | /my-work-orders、/work-orders、/work-archive、深链接与历史转派视图 | 已核查，结果及边界见coverage |
| 客户门户与短信边界 | root | customer-h5、客户身份API、外部短信与员工H5依赖 | 已核查，结果及边界见coverage |
| 评审样例与正式环境隔离 | audit_execution | /delivery/m/review、/delivery/review-scenes、写入保护 | 已核查，结果及边界见coverage |
| 通知日志重试与外部依赖 | root | 飞书卡片与outbox、ERP/Base/审批/短信、系统日志 | 已核查，结果及边界见coverage |

字段及选项原始目录见inventory.json。修复和联合验证以verification.md为准，真实业务验收边界见coverage.md。盘点本身不视为运行通过。
