# 创建接口协调

Creation agent 正在实现：

- 新服务 `GridAssociationCreateService`、新控制器 `GridAssociationCreateController`，由 root 在 TicketModule 注册 providers/controller，并同模块提供 `ProjectSetupService`（从 service-center 导入类并注册即可，其依赖 BaseRepository 已有）。
- 路径 `GET /api/delivery-migrated/project-association/:id/create-options?kind=project|subsystem`：按用途读取独立表schema；返回 `softwareTypeInput:'text'`、`solutionOptions`、`projectFields`、`providers`、`staff`。解决方案仅提供正式Base已存在且执行分类已映射的选项；项目用途不依赖子系统schema/人员以外权限。
- `POST .../:id/create-project`：`{requestId:UUID, revision:number, values:{"项目名称":string,"详细地址":string,"接单责任归属":"我方网格负责"|"服务商负责","售后负责经销商"?:string[],"项目指定接单负责人"?:string[],"备注"?:string}}`，返回`{id,name,address}`，不自动关联。
- `POST .../:id/create-subsystem`：`{requestId:UUID, revision:number, projectRecordId:string, name:string, softwareType:string, solutionTags:string[]至少1, remark?:string}`，返回`{id:"base:rec...",recordId,name,parkcode:null,softwareType}`，不自动保存工单关联。
- React组件 `GridAssociationCreate`，props `{ticketId,revision,kind:'project'|'subsystem',projectRecordId?,serviceAddress?,onCreated,onCancel}`；root接入页面。

权限已衔接backend公共 `authorizeGridTask / gridReferences / assertGridProject`，无新增授权旁路。创建服务同时保护实际调试已开始/终态，按当前revision复核。

已额外注入SubsystemAssociationService，options(kind=subsystem)和createSubsystem复用preparationPermission；TicketModule现有provider无需额外改动。scope允许pending_construction/pending_debug_approval准备。创建UI按ticket/kind/project持久保存待恢复请求至sessionStorage，成功清理，useRef挡同步双击。正式建档来源实际选项已核实“交付工单”，运行时完整写字段均预检。22组服务回归通过，真实schema证据creation-schema-evidence.json，DOM及生产真实建档仍由root验收。

P2写后403修复已完成：外部写请求发送前持久writeAttempted；后续首次/重试回读、缓存失效、事务及重试前置权限错误一律502+creationMayExist:true，保留原UUID。共享前端错误策略canReplaceGridCreationRequest额外防止含可能已创建标记的400/403清除请求。累计27组服务及前端错误策略PASS，详情creation.md。root可继续原DOM“模糊响应关闭/刷新恢复同UUID”场景，服务器当前将真实写后403归一为该502语义。

CLI当前user读取正式Base字段返回91403；随后以现有生产应用身份只读核实两表fields均code0。软件类型实际为text（不是单选），解决方案标签为多选真实选项，业务系统名称text、所属项目双向关联、实例核实状态包含待核实/已核实。新建表单采用名称/软件类型/解决方案标签/备注，不提供手工ParkCode。项目复用现行PC正式可写字段与ProjectSetupService.prepare；现有正式字段不存在产品类型/系统软件，不能沿旧SQL表字段写入。创建服务运行时再次核实schema。
