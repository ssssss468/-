# 正式派单与集成

2026-12-16。用户已指令“你派单完成开发并测试验证”，视为批准六票拆分及验收方式。issues为正式任务，drafts保留历史。规格和proposal中等待确认描述由本记录覆盖。

| 票 | 执行人 | 独立工作树 | 范围 |
| --- | --- | --- | --- |
| 01 | subsystem_core | ais-subsystem-create-core | 正式字段、编号及幂等、创建服务、管理表单、来源检查与测试 |
| 02、05 | subsystem_history | ais-subsystem-create-history | 历史预览、计划、回填恢复工具与隔离验证 |
| 03、06 | 主会话 | ais-subsystem-create-design | 编号跨页面展示、集成、自验、发布及正式回读 |
| 04 | subsystem_templates | ais-subsystem-create-templates | 软件系统驱动设备调试模板、历史保护及验证 |

基点main cb931cb，sprint/default 48cb94f。最新finished release7719856740485991692部署3b0e629。开发代理不提交、不发布、不写生产，主会话统一集成。

正式新字段约定为子系统编号和软件系统。旧业务系统名称、record_id、项目工单授权引用不覆盖。主会话显示以编号为主但保持旧名称业务语义，以免破坏授权回填原目标保护。

不得控制系统鼠标或焦点。类型、静态、真实服务HTTP及DOM验证、正式发布与历史执行结果分别记录；派单不等于完成。
