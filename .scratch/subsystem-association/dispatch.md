# 子系统关联01—03派单与集成约定

Execution: in-progress
Approval: 2026-12-15 用户“你派单开发”。

基线：origin/sprint/default=9d24acc，最新finished release=7719524371446696891 @276ee4d。正式开发前已fetch核对。主集成目录C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-int/aiservice-src。

## 影响清单

共享关联标识、Base主数据读取和映射、旧SQL只读兼容、普通字段保存保护、专用关联接口/事务、PC/H5关联区、调试通知文字、调试与审核回显、原设备影像校验、来源检查和回归。无新建主档、无数量回写扩权、无历史批量迁移。

## 契约

- 新正式关联ID使用显式命名空间 `base:rec...`，历史UUID保留。storage仍在deliveryFields JSON中，不新增SQL主档。
- 共享契约模块名 subsystem-association，由后端工作组创建并导出 SubsystemAssociationDocument。
- GET `/api/delivery-migrated/delivery/tickets/:id/subsystem-association?search=&cursor=&pageSize=`。
- PUT 同路径，body仅 `{revision:number,subsystemIds:string[]}`；返回完整关联文档。
- 文档：ticketId、revision、canEdit、lockedReason（string）、selected（DeliverySubsystem[]）、items（DeliverySubsystem[]）、hasMore、nextCursor（optional string）。
- DeliverySubsystem兼容扩展可选 source:'base'|'legacy'、missingFields:string[]、sourceParkcode:string|null。items用ready缺失判定可从missingFields长度得出，selected包含旧对象。
- 正式档案字段已通过应用凭证只读核实：业务系统名称(text)、软件类型(text)、业务系统parkcode(text)、来源parkcode(text)、解决方案标签(multiSelect:出入口/车位引导/人行门禁/充电/城市停车/其他)、所属项目(link)、授权有效期(date)、实例核实状态(select)、演示数据(checkbox)、备注、原系统项目ID。没有独立产品类型、数量字段。
- 执行分类只能依据正式“解决方案标签”的明确值，不能从名称猜测。未知/空标签显示缺项，不允许新增关联绕过影像要求。多标签不得只取首项而漏掉要求，保留全部明确标签并按既有分类规则取要求并集（主会话集成核查）。
- 既有目录和项目页签只读；正式关联不写Base。旧SQL仅历史读取，04/05不实施。
- 允许调试节点准备期更换非空关联；有签到/实际draft/完成标记/回单或终态锁定。预约、出发本身不算实际调试开始。施工阶段只读。
- 管理员/交付经理与当前主调试人服务端授权，协助人只读。拒绝普通保存修改关联/数量绕过专用操作，但允许无变更的历史值保存。通知仍走旧卡落点，不另建发送循环。

## 分工

后端工作组：server/**、shared/**、专用tests和核查文档。完成01的引用/读取及02/03的服务端业务与权限。不得编辑client/**或共享基线。

界面工作组：client/**及界面专用验证脚本。完成PC关联区、H5本人办理、状态回显和交互；可依据固定契约并行准备，后端集成并通过后才关闭依赖票。

主会话：实际Base schema核验（已完成）、多标签规则核查、集成与独立回归、基线和外部HTML同步、版本差异审查。只有主会话合并提交发布；子代理不提交、不push、不发布。

所有代理禁止控制系统鼠标、焦点及用户键盘。浏览器验证只允许ego-browser确认无输入干扰的DOM/协议能力。
