# 项目记忆

## 发布被拦「分支落后于主分支」：多 worktree 半成品 merge

- 现象：+release-create 报 400002552「分支落后于主分支，请先 Rebase」；且线上某轮发布的 commit 在本地分支历史里查不到（git cat-file 不存在）
- 根因：仓库多 worktree 并发，同事改动在 origin/main 上；另一会话已把 main 合入 sprint/default 并提前 push 了 merge commit，但工作区还遗留 5 个未提交文件（新页面未 add、合并结果未落树），origin/sprint/default 与本地 HEAD 引用可能未同步刷新
- 修复：`git fetch origin main` → 查 `git status` 找遗留 M/?? 文件 → 确认无冲突标记（grep <<<<<<<）→ type:check → git add 补齐提交 push → 重新 +release-create；线上发布 commit 不在分支历史时先查 `git ls-remote --heads origin` 找它实际所在分支
- 补充（2026-12-21）：git merge 自动成功、无冲突标记 ≠ 合并正确，仍会有语义冲突——①两个并行分支向同一 interface 加同名字段（TS2300 Duplicate identifier，删无注释版）；②一侧重构 service 删了方法、另一侧仍调用（改迁移到新权限模型 resolveStaffIdByUserId+permissionsForStaff）；③同一 Injectable 被注册进两个 module（oxlint injectable-should-be-provided，留 @Global 的 DeliveryDirectoryModule 那份、删 TicketModule 本地重复，否则双实例双定时器）。合并后 type:check server+client 与 precommit lint 都要过再 push
- 再补充（2026-12-21）：其他 worktree push 上来的 merge commit 自己解决冲突时会丢变量定义（TS2304 Cannot find name），症状只在 type:check 暴露——本次远端 0c8e281 合并后 legacy/DebuggingExecutionPanel.tsx 丢了 completeTask/currentLabel/executionLocked/submitErrors 四个定义。修复法：从业务分支父提交 `git show <业务提交>^:<文件>` 取原定义（currentLabel=taskNames.find(t=>t[0]===task)?.[1] 放在 unfinished 后；completeTask/executionLocked/submitErrors 按原顺序插回），补齐后重跑 type:check:client
- 再补充（2026-12-22）：commit_task 失败后工作区可能被并发会话 reset 分支 + auto-upgrade 提交，自己未提交的改动会被一并抹掉（git status 变 clean）。重新编辑前必须先 `git log --oneline -3` 和 rg 抽查关键符号确认基线，不要假设文件还是自己改过的状态；未提交内容无法从 git 恢复，需要按原方案重放编辑

## 飞书应用读 Base 报 91403 Forbidden

- 现象：用应用 app_id/app_secret 换 tenant_access_token 成功（code=0），但调 bitable/v1/apps/{token} 返回 91403 Forbidden
- 根因：应用未被加为该 Base 的协作者（与应用 scope、token 无关）；drive +member-list 里看不到应用成员
- 修复：`lark-cli drive +member-add --token <base_token> --type bitable --member-type appid --member-id <cli_xxx> --perm view --as user --yes`，授权后需重新验证；注意 --member-type 支持 appid（多数文档只提 openid/email）

## 本项目飞书环境约定

- 应用凭证走应用环境变量：LARK_APP_ID / LARK_APP_SECRET（dev 已配置）；改完必须跑 `.agent/skills/lark-apps-ops/scripts/env-apply.sh KEY` 让预览进程重启生效，只写 +env-set 不生效
- 目标 Base：艾服务｜项目与服务基础档案，token `BmOzb7BCTaqLOosyCTecMi2Enkh`（飞书域名 akeparking.feishu.cn）；同名 Base 有多份，以 token 为准不要凭标题猜
- 线上（online）环境变量未配置，需要时单独 +env-set --environment online --yes

## 金蝶 ERP 凭据与销售员电话取数

- 2026-12-18 起 ERP 专用账号 99994（LoginByAppSecret 的 username）替换苏柳方个人账号；dev/online 均已通过 +env-set 配 ERP_K3CLOUD_USERNAME/APP_ID/APP_SECRET。旧个人账号对 BD_Empinfo/SEC_User 报"没有查看权限"
- 销售员电话链路：合同 CRM_Contract.FSalerId → BD_Saler.FEmpNumber（员工编码）→ DB_Person.FNumber=编码 取 FMobile。99994 可读 DB_Person（有移动/固定电话字段）；BD_Empinfo、SEC_User 无权限不要再走这条路
- salesPhone 落库在工单 source.salesPhone 与合同行 dly_contract.deliverySource.salesPhone（ensureLocal/ensure 接口回写）；只读详情 buildDeliveryReadonlyDetails 对工单快照缺值用 summary 兜底读合同行快照

## 服务人员/服务网格数据源已切到妙搭 PG（2026-12-18）

- 决策：staff/grids 两个资料实体的唯一数据源是 PG 的 dly_staff / dly_service_grid（即"后台数据库"）；原艾服务 Base 的 staff(tblJXWZCI0P0VaWE)/grids(tblCYMNvjCMYCSG7) 表已废弃，不再作为读取或维护来源
- 实现：server/modules/service-center/pg-directory.service.ts 接管 list/get/save；directory.service.sync() 不再把 Base staff/grids upsert 覆盖进 PG；metadata 里 staff/grids 写权限不再依赖 AISERVICE_WRITES_ENABLED 环境开关（其他实体仍依赖）
- 遗留：projects/contacts/providers/relations 仍在 Base（未切）；项目页 staff/grid link 标签、project-setup 网格搜索仍读 Base，后续要切时注意
- staff 新增必须先绑飞书用户（StaffAccountPicker），姓名取自飞书账号；PG platform_user_id 唯一，重复绑定靠 23505 冲突兜底

## 内部调试人员被误判为外部服务商，调试准备补齐通知被取消

- 现象：转派调试服务商后 queueResend/转派链路入队的 debug-info 补齐提醒直接 state=cancelled，调试服务商和项目负责人都收不到飞书推送
- 根因：`isExternalDebugStaff` 用 `!!providerId` 判外部，但内部员工档案（142 名在岗 internal_engineer）全部挂内部公司主体「艾科智泊」d186c797 的 provider_id，一律被误判为外部
- 修复：外部判定只认 `staffType === 'provider_engineer'`（server/modules/delivery/debug-preparation.ts）；provider_engineer 档案才是外部服务商联系人。判定同时影响转派后补齐通知目标人（外部→项目负责人代填）与项目/子系统关联授权路径

## 外部调试服务商（含协助调试）准备未齐时补齐卡片误发施工群

- 现象：协助调试选了未绑定飞书的外部服务商（provider_engineer、platformUserId 为空），「请补齐调试准备信息」卡片发到施工派单群而非项目负责人
- 根因：debug-task-notification.service.ts send() 的 `!person.platformUserId` 分支未区分外部人员，直接走 providerAssignmentGroup 群卡
- 修复：该分支外部人员改走 redirectToPreparation；preparationTargetId 增加 job staffId 判定（外部含协助→projectManagerStaffId），debug-info 校验同时识别 assistDebugStaffId 为外部时目标为项目负责人

## 子系统 Base 表与模块约定

- 子系统管理唯一来源：艾服务 Base `BmOzb7BCTaqLOosyCTecMi2Enkh` / 子系统表 `tbloAMJfYOKuXrxI`；应用通过 LARK_APP_ID 凭证调用 callLarkJson 读写（lark-cli 用户身份对这份 Base 报 91403）
- 2026-12-18 新增字段：子系统名称、服务地址、经度、纬度、创建时间、创建人、删除标记；列表过滤 演示数据=false 且 删除标记=false
- 飞书应用缺少 `base:record:delete` 权限：物理删除报 scope_missing，deleteOfficialSubsystem 降级写 删除标记=true 隐藏；开通权限后自动物理删除
- 开发库子系统编号流水与正式 Base 历史编号（最大 SYS-202612-020367）会冲突：已把 dev dly_sys_param 的 subsystem-number-sequence:v1 对齐到 20367，create 服务另有编号占用检查与顺延

- 调试准备未齐（关联项目/关联子系统/运营使用方）时补齐提醒只发工单项目负责人 projectManagerStaffId，不发调试服务商或施工群；项目负责人可办理项目关联、子系统关联、运营方管理方填写；准备齐备后向调试服务商发「您有新的调试任务」执行工单卡（notifyExecutionReady，支持施工待派单阶段）

## 调试执行审核链路（外部调试服务商）

- 触发时机：外部人员（provider_engineer/provider_dispatcher/dealer_service）提交回单→客户扫码评价→status=pending_internal_acceptance→推「调试工单待审核」群卡到调试审核群；内部调试 reviewRequired=false 直接进验收
- 审核页 /delivery/debugging-review/:id 与施工审核页同构：state.reviewAt+reviewHistory 记录审核时间与变更；审核不通过→回 pending_debugging 并私发「整改」卡片给调试服务商（enqueue reject，含 reviewNote）
- 审核通知队列前缀 debugging-review-notice:（sysParam），群配置走 ReviewChatConfigService.resolve().debugging

## 项目关联「请关联项目」卡片固定发给本单项目负责人

- 2026-12-18 起：创建交付工单后 project-association 卡片收件人固定为本单项目负责人（deliveryFields.projectManagerStaffId → staff.platformUserId → 飞书 user_id），不再用 delivery-project-associator 配置的群/私聊办理人；config 仅兼容历史群待办（target='group' 的旧 job）
- 改动点：project-association.service.ts queue() 不读 config，统一写 gridStaffId；notify() 条件 `mode==='grid-preparation' || gridStaffId` 解析负责人发卡；member() 按 gridStaffId 判定；/delivery/association-settings 页改为固定说明

## 需施工工单建单即派单（2026-12-18 与项目关联解耦）

- 决策：需施工工单创建后直接落 construction/pending_dispatch，不再等项目关联（pending_project）；建单同时触发服务商确认群卡（ProviderAssignmentService.queue）
- 转派门禁：constructionTransferState 删掉 pending_dispatch 且无 constructionStaffId 的「待首次服务商确认后回填」拦截，建单后即可在详情直接转派
- projectId 不再是前置：provider-assignment queue/complete/retryPending、construction/debug task notification 的 queueCurrent/send、H5 mobileTasks 全部去掉 !projectId 判定；subsystem-association 的「请先关联项目」仍保留（调试准备依赖项目）
- 关联待办保留但不阻塞：grid-preparation job 允许在 pending_dispatch 办理；关联完成事务 alreadyInNode 保护——工单已在目标节点时只回填 projectId/字段，不重置 currentNode/status/handlerStaffId（否则已确认的施工服务商会被打回）
- 无需施工工单仍走 pending_project 老链路（调试准备依赖 projectId）

## server 端改完代码必须 npm run build:server 才生效

- 现象：源码改完、type:check 通过，但接口报 `xxx is not a function`（dist 旧产物）
- 根因：dev server 运行 dist/server 编译产物，不直接跑 ts 源码；改 server 代码后平台热重载不会自动重编 swc
- 修复：改完跑 `npm run build:server`（只写 dist/server，不碰 dist/client 预览入口）；编译后 dev server 自动拾取重启，期间接口短暂 502 属正常
- 另：swc 编译不允许 `||` 与 `??` 直接混用不加括号（如 `a || b ?? c`），必须 `(a || b) ?? c`

## 补齐调试准备卡片点进关联页 400 空态

- 现象：飞书「请补齐调试准备信息」卡片点继续关联，/delivery/associate/:id 报 400「本工单没有待关联项目任务」，页面只剩重试按钮
- 根因：project-association.service.get() 先读 delivery-project-association 待办 job，不存在即 400；且子系统关联权限仅在 grid-preparation 待办时开放，非待办直达者办不了子系统
- 修复：get() 改为先载工单、job 可空；待办缺失时按工单授权（管理员/项目负责人/当前调试人员）；子系统权限始终按工单状态计算并把 lockedReason 返回前端展示。前端 ProjectAssociationPage 子系统面板按 canAssociateSubsystems/subsystemLockedReason 渲染，不再仅限 gridAssociation

## 运营/使用方与现场联系人从档案下拉选择并可新增

- 编辑入口：ProjectAssociationPage 的运营/使用方走 parties 档案；DeliveryFieldsPanel（工单信息编辑）、DeliveryCreateDialog（新建工单）及 H5 mobile-delivery-home.html 的现场联系人/联系方式走 contacts 档案（选联系人自动带出电话）
- 共用组件 client/src/delivery/DeliveryArchivePicker.tsx（搜索下拉 + 新增弹窗），接口 /api/delivery-migrated/delivery-archives/{parties|contacts} GET/POST，服务 server/modules/delivery/delivery-archive.service.ts
- 写入约束：AISERVICE_WRITES_ENABLED=false 且 DEMO_WRITES_ONLY=true，不能走 BaseRepository.write；新增直接 callLarkJson 写艾服务 Base 的 parties/contacts 表（client_token 由名称哈希生成，前置同名或同名+电话去重），状态固定写「有效」、演示数据=false
- 自测遗留：[API_TEST]运营方档案测试 / [API_TEST]联系人测试（13800000000）两条档案记录，应用无 Base 删除权限无法清理

## 交付角色权限四角色模型（2026-12-18）

- 模型：内置角色仅 4 个（dly_delivery_role builtin）：管理员=平台 aiservice_admin 直通；施工组=施工 view_all/execute_any/review/transfer + 外部调试 external_view/external_execute/external_review/external_transfer；调试主管=调试 view_all/execute_any/transfer；调试人员=无权限点，仅本人工单（转派本人工单已放行）
- 外部调试工单判定：ticket deliveryFields 的 debugStaffId/assistDebugStaffId 对应 staff.staffType='provider_engineer'（见 ticket/external-debug-ticket.ts）
- 施工审核/调试审核的「审核群成员兜底」已删除，只认角色权限点；权限管理统一入口 /delivery/permission-admin（合并了旧 /delivery/roles 与 /delivery/permissions，旧文件保留但无引用）
- 坑：前端 searchInternalStaff 调的是 /api/delivery-migrated/internal-staff，实际后端挂在 api/delivery-migrated/settings/delivery-permissions/internal-staff，路径不一致会 404

## 调试客户评价无限制与建单二维码（2026-12-22）

- 调试客户评价不等待回单或状态：建单时 ticket-flow 调 DebuggingExecutionService.ensureCustomerToken 写初始调试快照（actionName 生成调试客户评价二维码），旧单由调试面板自动调用 command action='qr' 补齐；二维码支持复制
- 客户页 /delivery/m/debugging-acceptance/:id/:token 为独立「服务评价」表单（2026-12-22 起不再复用施工评价字段）：展示工单号/提单时间(createdAt)/解决时间(state.receiptAt)/项目名称；填 是否已解决(已解决|未解决)、服务态度/服务及时/技术水平/表达清晰 四项星级、必填评价说明、点击签名(手绘弹窗)；schema 在 shared/delivery-source/debugging-execution.ts 的 debuggingCustomerEvaluationSchema + DEBUGGING_EVALUATION_RATINGS（非 strict，旧评价字段自动丢弃）；confirmCustomer 存 debuggingState.customerEvaluation/customerAt 并由 controller 写入 submitterAccount/submitterPhone/submitterLoginProvider；仅当 row.status=pending_customer_acceptance 且 receiptAt 已存在时推进审核/验收，提前评价会在回单后自动衔接，审核退回清空评价可重填
- 准备态/关联锁定判断忽略仅 customerAt 或 done 仅含 acceptance 的调试快照
- 坑1：ensureCustomerToken 事务里 `select pg_advisory_xact_lock(hashtext($1))` 返回 void，Drizzle/postgres.js 解析失败报 500（建单和生成二维码都会挂）；必须 `::text AS locked`（同子系统编号锁写法）
- 坑2：调试客户评价 customer/:id/:token 曾挂在类级 @NeedLogin 的 DebuggingExecutionController 下，扫码未登录会 401；已拆出免登录 DebuggingCustomerController（同施工 ConstructionCustomerController），提交人微信/企业微信信息由 controller 从 userContext.extraInfo 提取
- 建单不再按 debugMode 限制，所有交付工单创建即生成调试二维码 token

## 施工/调试/验收取消提交前限制与提交后锁定（2026-12-22）

- 需求：提交前取消施工、调试、验收所有填写限制并行开始；提交后待审核/审核通过不可编辑，审核不通过/退回开放编辑
- 施工 construction-execution.service.ts：command 曾取消预约签到/影像清单/检查清单2份等前置校验；**2026-12-22 已恢复选择（客户评价除外）：**提交前必填预约上门、现场签到（及真实定位）、constructionSubmitErrors（施工前影像/完工影像/检查清单），前后端同校验（前端 SubmissionFeedback 弹缺失项可跳转）；提交后推施工审核群卡（reviews.enqueue），客户评价后新推项目负责人通知 construction-customer-confirmed（已完成工单也允许发送）；state.submittedAt/completedAt 存在即锁（审核驳回清空解锁）
- 调试 debugging-execution.service.ts：移除准备就绪 requireReady/子系统照片/任务完成/照片/施工确认表/预约与签到前置；canEdit=assignedActor&&!state.receiptAt&&非closed/cancelled；command 在非 review 路径遇 state.receiptAt 拒绝（checkout/return 回单后仍允许本单调试人员）；审核退回清 receiptAt 解锁；提前提交在施工 nextNode 按 receipt/customer/review 接续
- 验收 acceptance-execution.service.ts：canEdit/canSubmit=指定验收人&&job.state=pending&&非closed/cancelled，任意节点可暂存/提交（无 job 时 submit 新建 complete job），提交后锁定并取消提交后再修改；submitted(id) 给施工 nextNode/调试 next 判断提前提交直接完成
- 前端 ConstructionExecutionPanel / DebuggingExecutionPanel / AcceptanceExecutionPanel 同步移除 submit 校验与按钮禁用；锁定由后端 canEdit / submittedAt / receiptAt 驱动
- 2026-12-22 补：调试提交回单不能自动完成节点——submitReceipt 不再循环 action='task' 补齐 done，后端 receipt 不再无条件补全 done；改为 shared/delivery-source/task-submit-validation.ts 的 debuggingReceiptBlockers 校验 inspection/devices/training 必填项与照片/模板变更，缺项时前端 alert+toast、后端 400 列出节点及缺失项拒绝提交

## 子系统数量字段按软件系统分类（2026-12-22）

- 规则：停车收费系统填车位数+通道数；车位引导/路边停车仅填车位数（通道数隐藏并清空）；人行门禁两者都不填。契约在 shared/subsystem-management.ts 的 SUBSYSTEM_COUNT_RULES / subsystemCountRules / normalizeSubsystemCounts / subsystemChannelVisible
- Base 子系统档案表新增「车位数」数字字段（type 2），base.repository 的 assert/ensure/create/update 均已接入；历史记录车位数/通道数可为空
- H5 调试任务按通道拆分「通道调试」仅对停车收费系统生效（device-channels.ts 用 subsystemChannelVisible，兼容无分类历史模板）

## 软件授权申请审批流程配置与撤回 ID 类型（2026-12-22）

- 现象：创建软件授权申请 approval-fields 报 409「常规软件授权流程缺少匹配定义，现有配置实际为平台功能申请流程/开放平台接口申请」；撤回审批报 400 飞书返回 invalid open_id [11360]
- 根因：dev 库 dly_sys_param 的 license_approval_code_* 发生错位（regular=平台流程 code、platform=开放平台 code、缺 open_platform），与线上不一致；撤回接口未传 user_id_type，默认按 open_id 解析而传的是员工 user_id
- 修复：按线上值回填 dev dly_sys_param（regular=A0B0265E-6ED8-44B5-BFA3-730E067AA537，platform=561B0EF7-ABF8-4F87-BD06-A5CDDFC3A10E，open_platform=673F880C-DFE7-41E1-9C10-29029F56F038）；instance.cancel 加 params:{user_id_type:'user_id'}；申请人目录 searchCurrent 在登录显示名与通讯录不匹配时，用 AuthNPaasService.listUsersByIds([userId]) 取规范姓名回查

## 软件授权申请表单字段（2026-12-22）

- LicenseCreateForm：关联项目下拉取后台项目列表 /api/delivery-migrated/projects（keyword+page，pageSize=50 滚动加载，label=name · projectNo）；创建项目复用后台 ProjectFormDialog（onSaved 回传 Project），创建后插入下拉首位并自动选中
- PG 项目 id(uuid) → Base 项目档案 record_id 映射：dly_service_project.source='target_base:recXXX' 或 projectNo='BASE-recXXX'（项目列表 API 返回的 source 被 PROJECT_SOURCES 收窄成 null，不能拿接口值判断）；LicenseSubsystemSourceService.linkedBaseProject 统一映射，list(projectId) 与 resolve(related_project_id) 都先转 Base rec id 再过滤/校验，无映射的后台新建项目返回空子系统
- 后端必填 related_project_id/software_system；服务单位已全面移除（表单/shared 校验/licenseVisibility），审批定义仍必填的「服务单位」「ERP订单明细」在 server license-approval-form.ts 的 REMOVED_FORM_FIELDS 豁免空值拦截；申请页审批动态字段按 LICENSE_APPROVAL_HIDDEN_FIELDS（shared/delivery-source/license-approval-fields.ts）隐藏，已含「业务员」「ERP订单明细」等

## 项目档案指定接单人报「请选择一条有效档案」（2026-12-22）

- 现象：新增项目档案选好经销商与售后接单负责人后，报「项目指定接单负责人请选择一条有效档案」
- 根因：staff 已切 PG（列表返回 dly_staff 的 uuid），但 project 仍存 Base 且 validateValues 只认 rec 记录 ID；下游 project-setup/service-center/grid-association-create 还按 base.get('staff') 回查
- 修复：dly_staff.staff_no='BASE-'+Base recId 做双向桥接；PgDirectoryService.resolveStaffLinks 接受 uuid 或 rec 并返回 active/providerId/baseLinkId，service-center save 先把 staff 链接字段（项目指定接单负责人、服务商默认接单负责人）归一化成 Base rec 再校验写库，prepare/经销商与所属服务商校验统一查 PG（providerIdByLink 映射经销商 rec→PG provider uuid）；无 BASE- 映射的新建本地人员（STF-…）无法写入 Base 关联字段会明确报错

## 新建交付工单服务地址默认 ERP 交货地点（2026-12-22）

- 金蝶 CRM_Contract 交货地点字段是 `F_ora_Remarks1`（文本，表头字段，字段名不直观）；erp-contract.service 查询 FieldKeys 末尾追加，解析进 ErpContractItem.deliveryAddress 并写入合同 deliverySource.deliveryAddress（shared contractDeliverySourceSchema，旧数据默认 ''）
- 新建工单默认链路：PC DeliveryCreateDialog / H5 mobile-delivery-home.html 选中合同后取 create-context.source.deliveryAddress（H5 列表 item 也带 deliveryAddress）填入服务地址并立即触发 geocode 识别，用户可编辑；H5 需用列表字段立即填，create-context 有 ctxLoaded 缓存切回同合同不会重拉
- 其它服务地址入口：项目关联页新建项目默认取工单服务地址（已随）；子系统创建默认取项目档案详细地址；项目档案/软件授权无合同带出。高德对部分交货地点（如「佛山市高明区新城市场」）只识别到村庄级会提示定位过粗，需用户补充地址后重新识别

## 施工转派校验改按 Base 服务商联系人（2026-12-22）

- 现象：转派弹窗选得到 Base 启用联系人（如粤智建/江泽二），提交却报「请选择启用中的施工服务商」
- 根因：下拉选项来自 Base 服务商档案（准入=通过）+ 服务商联系人（角色状态=启用），但 transferConstruction 只查 PG dly_staff 且要求 status=active，Base 联系人未物化到 PG 即被拒
- 修复：抽出 ProviderContactDirectoryService（provider-assignment.service.ts 原方法，ProviderAssignmentService 保留转发），DeliveryFieldsService 注入 providerContacts；转派先 resolveExternalStaff（Base 联系人校验）再 materializeExternalStaff 物化到 PG dly_staff（staffNo=BASE-<联系人record_id>）后回填 constructionStaffId/handlerStaffId；TicketModule 注册新 service

## 工单物料清单取 ERP 销售合同合同明细（2026-12-22）

- 来源：金蝶 CRM_Contract 的合同明细分录 FCRMContractEntry；ExecuteBillQuery FieldKeys 直接写 `FID,FRowType,FMaterialId.FNumber,FMaterialId.FName,FMaterialId.FSpecification,FQty`（勿加实体前缀，会报「元数据中标识为 FCRMContractEntry 的字段不存在」）
- 字段映射：FRowType 枚举 Standard/Parent/Son/Service → 标准产品/套件父项/套件子项/服务；materialRows 行保留 serviceMaterialCode（物料编码）与 materialList（物料名称）兼容旧校验，新增 productType/specification/quantity
- 落库：erp-contract.service.ensureLocal 写合同 delivery_source.materialRows 且 materialOrderNo=''；delivery-fields.service 读取时入单快照无物料则回退合同行快照并忽略订单号匹配；旧工单需重新 ensure 同合同一次才会显示物料

## 外部人员限制创建交付工单（2026-12-22）

- 需求：/delivery/m 可分享给外部服务商，但不能看到/使用创建工单
- 判定：mobile-work/context 返回 canCreate（管理员或内部 staffType）；外部类型 provider_engineer/provider_dispatcher/dealer_service 为 false
- 实现：ticket-create-access.ts assertCanCreateDeliveryTicket 校验 intake 提单接口（返回 403）；/delivery/m 返回箭头、/delivery/m/start 创建卡片仅 canCreate 显示，/delivery/m/create 重定向 /delivery/m

- 补充（2026-12-22）：canCreate 只认人员档案类型（内部 staffType），管理角色不直通——外部联调账号（provider_engineer）即使被授 aiservice_admin 也不能创建；`POST /tickets/delivery` 与 intake 接口均校验；HTML 列表页创建卡片按 canCreate 控制；若外部账号仍有管理角色，PC 后台仍可见管理内容，需收回角色

## 软件授权审批进度同步评论/审批意见（2026-12-22）

- 飞书审批意见在 instance.get 的 timeline[].comment（带 task_id 可映射 task.node_id）与 comment_list；实例评论区走 SDK `client.approval.v4.instanceComment.list`（资源名 instanceComment，不是 instance.comment；params 需 user_id_type=user_id + user_id=实例发起人 lark id）
- 进度节点 comments 归集：task_id 精确匹配 → 同审批人任务时间区间 → 评论时间匹配已到达节点 → 兜底最后审批节点；审批意见与 timeline 按 user|content 去重

## 软件授权申请人部门名称取不到导致提交被拦（2026-12-23）

- 现象：管理员/系统管理员提交软件授权申请报 409「飞书通讯录暂无申请人部门，请管理员核对目录可见范围」，但其在飞书架构内且有部门
- 根因：应用通讯录可见范围不含该部门时，飞书 contact.v3.department.get 返回 code=0 但 department.name 为空（user.get 的 department_ids 仍正常返回）；平台目录 search 也未必返回 department，原 searchCurrent 把部门名称当硬门槛
- 修复：license-applicant-directory.service.ts 部门名改多级兜底（平台目录 → 飞书 department.get），取不到返回空字符串不阻塞提交（审批表单「部门」字段用 applicant_department_ids）

## 客户评价二维码扫码进飞书登录或链接不可用（2026-12-23）

- 现象：扫码后跳主应用飞书登录，或链接不可用；根因是主应用 app_17jva2s4uvj 有平台前置登录墙，客户评价必须走匿名手机入口 app_17m3k7g91jy，不能切回主应用
- 修复：client/src/employee-auth/employee-links.ts 的 customerPageUrl 固定返回 `https://m9odojouw5.feishuapp.com/app/app_17m3k7g91jy` + path
- 配置：手机入口线上 `EMPLOYEE_PORTAL_KEYRING_5` 与主应用 3 号开放接口密钥 1884719793910811 各补 8 条 customer-eval 路由（auth/send、auth/login、construction/:id/:token 及 /submitted、debugging/customer/:id/:token 及 /submitted）；门户代理免员工会话但校验 Origin 与上游密钥路由，已发布门户 release 7722436871448087527

## 外部人员以施工管理系统最新为准（2026-12-23）

- 决策：施工管理系统（Base Vsww providerArchive/providerContacts）是外部人员唯一来源；同一账号有内部档案+外部联系人时内部优先；后台人员档案外部同步记录只读
- 实现：dly_staff 新增 staff_source（internal/construction_management）；directory.service.loginStaff/syncIdentity 与 ProviderContactDirectoryService 按施工管理系统最新启用联系人及准入服务商同步/停用外部档案；H5 内部判定与建单限制按 staff_source 而非 staff_type；派单候选人匹配内部档案时用内部 staffId
