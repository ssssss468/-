# 2026-12-15 工作区入口（用户最新确认）

当前项目仓库是 D:\workbuddy数据\艾服务开发\aiservice-src。原 D:\chatgpt数据\aiservice-miaoda 主工作区已废弃，不再要求打开或读取该目录。开发、合并与验证继续使用当前仓库的独立 git worktree，避免并行会话互相覆盖；保留其他会话尚未提交的改动。

## Agent skills

### Issue tracker

需求规格和任务使用本地 Markdown，存放于 `.scratch/<feature-slug>/`。见 `docs/agents/issue-tracker.md`。

### Triage labels

采用五个默认分诊标签，通过 `Status:` 行记录。见 `docs/agents/triage-labels.md`。

### Domain docs

采用 single-context 布局：根目录 `GLOSSARY.md` 和 `docs/adr/`。见 `docs/agents/domain.md`。

# UI development conventions

子系统管理与项目档案子系统共用SubsystemCatalogService，唯一来源为艾服务Base子系统档案。子系统归属项目，不直接关联合同。2026-12-18按用户思维导图重做子系统模块：创建含子系统名称/关联项目/服务地址（必填，自动取项目地址与经纬度，可编辑）/软件系统/软件类型；关联项目下拉支持按名称/编号模糊搜索（调用 /options?search= 参数），结果过多时提供加载更多按钮；弹窗不展示经度/纬度输入，经纬度以只读文字展示在服务地址下方（经纬度仍随所选项目带出保存）；创建/变更项目弹窗均提供【创建项目】按钮，弹窗复用服务台 RecordEditor（projects 创建表单），创建后回填所选项目并同步项目列表；列表展示子系统编号、子系统名称、关联项目、服务地址、软件系统、软件类型、业务系统parkcode、业务系统名称、创建时间、创建人，支持关键字/关联项目/软件系统/软件类型/核实状态筛选；操作含详情、编辑、变更项目、删除。业务系统名称与业务系统parkcode由授权审批通过后回填。Base子系统表新增子系统名称、服务地址、经度、纬度、创建时间、创建人、删除标记；不恢复dly_service_subsystem主档。删除优先物理删除，飞书应用缺少base:record:delete时写删除标记隐藏。发布构建通过scripts/check-subsystem-source.cjs，详见docs/subsystem-catalog.md与docs/delivery/subsystem-create.md。

2026-12-16全模块核查覆盖：工单内新建子系统共用SubsystemCreateService、正式编号及同一创建弹窗，仍按本单人员、正式网格、项目、阶段和revision授权，新建后明确保存关联。19票及最终发布7719907156266372072 @06e26ce、43路由/17域覆盖、58测试及生产回读见.scratch/release-readiness/verification.md。PC/服务商/关联/本人/手机共同详情、任务入口、验收草稿、授权筛选分页及目录镜像兼容均已整合；真实业务接力与外部契约边界见coverage.md。

每次提交与发布前必须获取远端最新代码和线上 finished release 的 commit，基于最新版本增量修改，并核对拟发布提交相对线上 commit 的完整差异，确保此前已发布功能不被覆盖。保留他人提交；发现并发更新时重新合入、核对和验证，禁止用旧版本整文件覆盖或强推。记录本次比较的线上 commit、拟发布 commit 和差异范围。

Use the app_17jva2s4uvj application canonical components in client/src/components/ui for migrated delivery pages. Legacy Input/Button/Label exports delegate to these canonical components; do not reintroduce duplicate styles. Filter controls use a consistent 36px height, full column width, labels above controls, responsive grid and primary Query plus secondary Reset buttons. Date ranges reuse components/filters/DateRangeFilter with an accessible name and Chinese calendar. Creation date is the first filter; its empty state has no format hint. Sales owner filtering uses a text input and the salesName query parameter; preserve salesUserId for older clients. Do not replace business filter semantics with client-side pagination filtering.

The application code is app_17jva2s4uvj. Publish only after checking changed code and verify release commit/status. Use CLI; do not occupy the user's mouse. Update D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html when interactions change. Do not change workflow fields or statuses as part of visual cleanup.
2026-12-09新增流程覆盖：项目关联成功且需施工时，服务商改由施工调试服务商确认群填写后回填。卡片仅跳转真实表单，提交成功才变为已确认。详见docs/delivery/provider-assignment.md；项目关联原私聊链路保留。

2026-12-18：调试服务商转派/指定后若关联项目、关联子系统、运营/使用方未齐，补齐准备提醒只推送给工单项目负责人（projectManagerStaffId），不发给调试服务商或施工群；项目负责人可办理项目关联、子系统关联及运营/使用方填写。项目负责人补齐全部准备字段后，向当前调试服务商推送调试执行工单卡片（查看执行工单），施工待派单阶段准备齐备也推送。

2026-12-18：创建交付工单后的「请关联项目」飞书卡片收件人固定为本单项目负责人（服务地址匹配的网格员），不再使用后台配置的群/私聊办理人；/delivery/association-settings 页仅作说明。config 接口只兼容历史群待办。

2026-12-10覆盖：施工和调试可指定同一人员，兼任时H5按双方任务并集授权。无需施工需调试在关联项目后、需施工需调试在进入待施工后，向实际调试服务商个人推送具体工单。调试完成后的线上验收由苏柳方上传资料，客户模板由四级服务地址匹配的项目负责人办理；提交成功才变更已完成。PC/H5复用验收任务及权限，保存不推进，普通编辑不得覆盖任务附件。详见docs/delivery/acceptance-execution.md及最新HTML。

2026-12-22：关联项目页已关联工单直接在「项目名称」字段展示当前项目并支持下拉变更，不再要求填写变更原因；变更后自动同步工单标题/项目、子系统关联，并失效工单详情、我的工单（PC/H5/服务台）、施工调试执行、子系统关联、服务商确认等页面缓存。子系统管理「变更项目」弹窗同样在关联项目字段默认展示当前项目。变更接口 reason 字段保持可选以兼容旧调用。

2026-12-22 补充：变更项目页「关联子系统」改为单选（移除了已保存关联列表、搜索和独立保存/刷新/取消按钮），所选子系统随「确认变更项目」在提交时一并保存（同项目仅改子系统走子系统关联接口）；变更项目会同步新项目地址、省市区/经纬度及所选子系统，子系统候选支持按所选项目档案读取，关联后刷新工单详情、施工/调试执行、子系统关联等页面缓存；相关页面字段统一使用「子系统名称」。

2026-12-22 补充：关联项目变更后推送按节点与状态执行——待关联项目首次关联推送项目负责人；待施工派单只更新原工单与已发卡片，不推送施工人员；待施工通知已派单的施工、调试负责人；待关联子系统通知项目负责人核对新项目资料；待审批及编码回填阶段（软件授权审批/ParkCode回填，非调试任务审批）允许变更项目和调整关联子系统；待调试（尚未实际执行）通知当前调试负责人；已接单、已预约仅在确需纠错时通知受影响人员；已完成、已关闭、已取消仅管理员可纠错且不推送。

2026-12-22 补充：施工、调试、验收节点取消提交前的填写限制（预约/签到顺序、影像清单与检查清单、调试准备就绪与软件授权审批、任务/照片完整性、验收需进入验收节点或必传附件等），三节点可并行开始填报与提交。提交后锁定：待审核/待客户评价时不可编辑，审核通过后仍不可编辑，审核不通过/退回后开放编辑。锁定依据分别为施工 constructionExecution.submittedAt/completedAt、调试 state.receiptAt（审核退回清空后解锁）、验收任务 state=complete（提交后不再支持再次修改）。提前提交的调试/验收到流程到达对应节点时自动接续（验收已提交则直接完成）。

2026-12-22 补充：施工恢复提交前必填校验（预约上门、现场签到、施工清单要求的影像与检查清单），客户评价不阻塞提交；提交后推送施工审核，客户扫码评价后向项目负责人推送进度通知（construction-customer-confirmed，工单已完成时仍发送）。

2026-12-22 补充：子系统数量字段按软件系统分类显示并必填——停车收费系统填车位数+通道数；车位引导系统、路边停车系统仅填车位数（通道数隐藏并清空）；人行门禁系统两个字段都不填（隐藏并清空）。Base 子系统档案表新增「车位数」数字字段；子系统管理创建/编辑、列表/详情、项目资源面板、关联页/变更项目、工单只读详情、H5 工作信息与 H5 调试任务均按同一规则（shared/subsystem-management.ts 的 subsystemCountRules/normalizeSubsystemCounts）。H5 调试任务仅停车收费系统按通道数拆分「通道调试」资料，其余分类为单组；设备照片规则不变。

2026-12-22 补充：调试任务点击暂存时保存本次完成情况（本次完成说明、已完成任务、资料与附件快照），并结束本次到访（记录关闭标记）；调试任务必须先完成签退才可暂存（未签退前端禁用并提示，后端拒绝）；下一次到访必须重新填写出发时间、到场时间、签退时间、回到驻点时间。仅提交回单前的自动保存不结束到访。

2026-12-22 补充：软件授权申请创建表单：新增必填「软件系统」并与「软件类型」联动（按 SOFTWARE_TYPES_BY_SYSTEM 过滤）；「关联项目」下拉取后台项目列表数据（/api/delivery-migrated/projects，关键字搜索+分页加载），旁边「创建项目」按钮复用后台项目新建弹窗 ProjectFormDialog（字段与项目管理页新建项目一致），创建后把新项目回填进下拉并自动选中；先选项目再加载该项目的子系统（支持模糊搜索）与销售合同下拉（销售合同由 ERP 合同按项目名查询，原"合同编号"改名）；常规/特批申请移除「服务单位」，平台功能申请仍保留服务单位；移除「ERP项目名」，创建时隐藏车场编码（编辑保留只读）。后端 submission 校验必填 related_project_id/software_system；子系统来源校验必须属于所选关联项目（related_project_id 为 PG 项目 id 时经 dly_service_project 的 source/projectNo BASE- 前缀映射回 Base 项目档案 record_id 过滤子系统与校验归属，无 Base 档案的新建项目返回空子系统）。审批实例撤回使用 user_id_type=user_id。

2026-12-22 补充：软件授权申请创建新增「开放平台接口申请」类型（开发环境、项目合作模式、车场运营商名称、测试环境子系统名称/项目负责人、正式环境关联项目/子系统/软件类型/销售合同、开放平台申请资料申请文件链接），提交路由至开放平台接口申请审批流程；平台功能申请恢复服务单位填写并按平台功能审批定义读取申请功能选项与条件字段，付费支付服务同步客户私人账号字段。

2026-12-22 补充：软件授权「申请通道」仅常规软件授权(0)/特批授权(1)（含历史隐藏分支4）且软件类型为 MQTT/嵌入式(2) 或 TCP对接三方系统(11) 时显示并校验（shared/delivery-source/license.interface.ts 的 licenseChannelsVisible）；平台功能申请走云车场通道，开放平台接口申请(3)不显示申请通道，授权结果按普通单文件登记。提交与授权结果办理共用该判断。

2026-12-22 补充：平台功能申请(2)与开放平台接口申请(3)对齐旧系统字段显隐：「软件系统」仅常规软件授权(0)/特批授权(1)（含历史4）显示并必填，2/3 直接选择软件类型（开放平台按审批定义限定选项）；开放平台接口申请测试环境的「销售负责人」可编辑且必填（与常规/特批一致）。

2026-12-22 补充：新建交付工单（PC DeliveryCreateDialog、H5 mobile-delivery-home.html）选中销售合同后，服务地址默认填入 ERP 订单交货地点（金蝶 CRM_Contract.F_ora_Remarks1，经 erp-contract.service 写入合同 deliverySource.deliveryAddress，create-context 返回），并立即触发地址识别；用户可继续编辑或地图选址。项目关联页新建项目默认取工单服务地址，子系统创建默认取项目档案详细地址。

2026-12-22 补充：调试任务客户评价二维码页面改为独立「服务评价」表单（不再复用施工评价字段）：展示工单号、提单时间（工单创建时间）、解决时间（调试回单 receiptAt）、项目名称；填写是否已解决（已解决/未解决）、服务态度/服务及时/技术水平/表达清晰四项星级、必填评价说明、点击签名（手写签名弹窗）；提交保存 submitterAccount/submitterPhone/submitterLoginProvider（由 DebuggingCustomerController 从 userContext.extraInfo 提取微信/企业微信信息，逻辑同施工 ConstructionCustomerController）。shared/delivery-source/debugging-execution.ts 定义 debuggingCustomerEvaluationSchema 与 DEBUGGING_EVALUATION_RATINGS，debuggingState.customerEvaluation 使用新结构（容错旧评价字段）；CustomerAcceptanceView 泛型化并补充 createdAt/resolvedAt；调试面板提交后展示是否已解决、四项星级、评价说明、提交手机号。

2026-12-22 补充：软件授权申请「进度」弹窗展示飞书审批完整流程节点：后端 LicenseApprovalService.progressNodes 调用 approval.v4.instance.get（task_list 状态/时间）与 approval.v4.instance.preview（按 approval_code+form+user_id 预览全部节点及审批人 user_id_list/end_cc_id_list），并把飞书 user_id 经 AuthNPaasService.getBatchMiaodaUserIds 转妙搭 ID 后用 listUsersByIds 回填姓名；返回 LicenseApprovalProgressNode[]（提交/审批/抄送/结束，节点状态、审批人状态与到达/审批时间）。前端 LicenseApprovalProgress 组件用 Steps 渲染各节点及审批人、时间；飞书节点读取为空时回退本地 dly_license_flow_log 时间线。

2026-12-22 补充：权限配置「新建自定义角色」可同时配置交付工单权限；自定义角色 ID 在 read/write 掩码后增加 3 位十六进制交付权限掩码（aiservice_custom_<r>_<w>_<d>_<suffix>，兼容旧的两位段 ID），deliveryPermissionsForRole 解析该掩码参与交付权限判定；内置交付角色交付权限固定只读。

2026-12-22 补充：交付工单「物料清单」改为从 ERP 销售合同合同明细分录（CRM_Contract/FCRMContractEntry）取数：产品类型 FRowType（Standard/Parent/Son/Service → 标准产品/套件父项/套件子项/服务）、物料编码 FMaterialId.FNumber、物料名称 FMaterialId.FName、规格型号 FMaterialId.FSpecification、销售数量 FQty。erp-contract.service.ensureLocal 同步合同时写入 dly_contract.delivery_source.materialRows（materialOrderNo 置空），工单建单快照复制合同来源；delivery-fields.service 读取时若工单快照无物料则回退读合同行 delivery_source.materialRows，旧工单在合同重新同步后可显示。materialRows 行结构扩展 productType/specification/quantity（保留 serviceMaterialCode=物料编码、materialList=物料名称兼容旧校验），PC 只读详情/工单详情、手机详情与 mobile-delivery-home.html 均展示五列（产品类型、物料编码、物料名称、规格型号、销售数量）。

2026-12-22 补充：H5「我的任务」工单页的操作按钮不再随施工/调试任务 Tab 切换隐藏，统一按 shared/delivery-source/ticket-actions.ts 的 deliveryProviderButtons 角色矩阵显示「施工审核 / 外部调试审核 / 施工派单 / 调试派单」（PC 与 H5 接口 availableActions 共用）：施工组内部人员与管理员可见施工审核、外部调试审核、施工派单；调试派单施工组/内部调试人员始终可见，管理员仅外派调试工单可见、项目负责人仅内部调试工单可见，外部服务商与其他内部人员均不可见；已完成/已关闭/已取消工单不显示；外部调试审核仅外派调试工单显示；PC 工单详情服务商信息区管理员对内部调试工单仍保留调试转派入口。

2026-12-22 补充：调试「暂存」结束本次到访（visit.closedBySave=true）后，进度条「签到」「签退」节点回到未完成；重新出发/到场打卡后签到恢复已完成，重新签退打卡+回到驻点打卡后签退恢复已完成。节点完成判定与回单校验共用 shared/delivery-source/task-submit-validation.ts，已暂存的到访不再计入签到/签退完成，提交回单需重新签到、签退。

2026-12-22 补充：调试「暂存」不再把已上传的施工确认表从草稿中归档移除（否则暂存后现场核查节点回落为未完成、提交回单被拦「本次施工确认表图片」），仅提交回单时归档到 receiptConfirmations；重复图片校验只对比历次回单归档图片；读取历史工单时若草稿无确认表且尚未提交回单，回填最近一次暂存中的确认表。

2026-12-22 补充：调试提交回单（提交调试回单按钮已移至【签退】节点页面，暂存按钮保持全局不变）前必须完成除客户评价外所有节点：预约上门、签到、现场核查、设备调试、客户培训、签退（签退打卡+回到驻点打卡）；后端 receipt 与前端提交共用 shared/delivery-source/task-submit-validation.ts 的 debuggingReceiptBlockers 校验并列出缺项。外部调试提交即转 pending_internal_acceptance 并推「调试工单待审核」群卡；客户评价提交后再次推审核通知；提前在施工节点提交客户评价不再触发审核通知。调试进度节点顺序调整为：预约上门→签到→现场核查→设备调试→客户培训→签退→客户评价（最后一个节点）。

2026-12-22 补充：外部人员（staffType 非内部类型，如 provider_engineer / provider_dispatcher / dealer_service）不再允许创建交付工单。`/api/delivery-migrated/mobile-work/context` 新增 `canCreate`（管理角色或内部人员类型为 true）；`/delivery/m` 顶部返回客户端入口箭头仅 `canCreate=true` 显示；`/delivery/m/start` 入口页对 `canCreate=false` 隐藏「创建工单」卡片；`/delivery/m/create` 对 `canCreate=false` 重定向到 `/delivery/m`。后端 intake 提单接口（`POST /tickets/delivery/intake`、`GET/POST delivery/intake/contracts*`）统一经 `ticket-create-access.ts` 的 `assertCanCreateDeliveryTicket` 校验，非内部人员返回 403；管理员（aiservice_admin/delivery_manager）与内部人员类型不受影响。

2026-12-22 补充：施工提交按钮移至【完工影像】节点内容下方（仅完工影像节点显示，不再全局展示），全局操作栏仅保留暂存；调试提交回单按钮移至【签退】节点内容下方，全局操作栏仅保留暂存。

2026-12-22 补充：外部人员创建工单限制收紧为只按人员档案类型判定（内部人员类型 internal_engineer/internal_service/grid_staff/construction_manager/hq_dispatcher 才 canCreate=true），不再因平台管理角色（aiservice_admin/delivery_manager）直通；`POST /tickets/delivery` 同样校验仅内部人员档案可创建（403「仅内部人员可以创建交付工单」）。mobile-delivery-home.html 列表页「创建工单」卡片按 canCreate 控制显示/禁用/提交（不再按 canManage），`/delivery/m/create` 对 canCreate=false 提示「当前账号不能创建交付工单」。

2026-12-22 补充：软件授权审批进度同步审批意见/评论——LicenseApprovalService.progressNodes 读取飞书 instance.get 的 timeline（task_id 关联节点）与 comment_list（审批意见），并调用 approval.v4.instanceComment.list 读取实例评论及回复（失败仅告警不阻塞）；按任务/审批人+时间归到对应节点，节点返回 comments（kind: approval|comment，含作者姓名、时间、内容、replies）；LicenseApprovalProgress 在节点描述下方展示「审批意见」「评论」卡片。shared 类型 LicenseApprovalProgressComment/Reply。

2026-12-22 补充：常用入口页「交付」区块新增「交付工单入口」卡片，链接为 https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m（外部服务商分享入口，外部账号不显示创建工单）。

2026-12-22 补充：H5「我的任务」调试派单按钮与 PC 统一——管理员（aiservice_admin/delivery_manager）在内部调试工单也显示调试派单；shared/delivery-source/ticket-actions.ts 的 deliveryProviderButtons 中管理员条件不再限于外派调试工单（非结束工单且 dispatchMode != none）。

2026-12-22 补充：关联项目页「新建项目」改为弹窗填写（GridAssociationCreate 的 GridProjectCreate 用 Dialog 渲染，字段与创建/恢复逻辑不变）；其余新建项目入口（项目列表/项目详情/子系统管理/软件授权申请/子系统关联）均为弹窗（ProjectFormDialog、RecordEditor、SubsystemCreateDialog），无需一并修改。

2026-12-22 补充：取消「已有实际调试执行资料/历史调试执行记录」对关联锁定的限制——项目关联页（/delivery/associate/:id）的关联子系统在调试节点允许状态（或施工节点网格准备期）内即使已有调试执行资料也可调整，变更项目（/change）同步取消该限制（仍受 changePermission 与状态限制）。调整关联后调试草稿按当前关联子系统投影（shared/delivery-source/debug-template-state.ts 的 pruneRemovedSubsystemDraft，调试 get/command 过滤已移除子系统的 values/files 键），保存关联不会回退已开始工单的状态；运营/使用方（hasDebugExecutionRecord）锁定仍保留。

2026-12-22 补充：常用入口页「交付」区块删除「外派人员交付工单入口」卡片（外派应用 app_17m3k7g91jy），保留本应用「交付工单入口」（app_17jva2s4uvj /delivery/m）。

2026-12-22 补充：关联项目页（/delivery/associate/:id）统一为一个页面与一个底部提交按钮：未关联项目时标题为关联项目、按钮「确认关联并回填工单」走关联；已关联项目后标题为「变更项目」、按钮统一为「提交」（不再有「确认变更项目」按钮），页面上调整项目或子系统即按变更提交并同步工单标题/项目/地址/子系统及各页面缓存。不再常驻红色「新项目不能与当前项目相同」提示（改为未改动时的中性提示「选择其他项目或调整关联子系统后提交」），无变更权限时展示 changeLockedReason；运营/使用方有未保存修改时提示先保存。

2026-12-22 补充：关联项目页（/delivery/associate/:id）项目下拉统一按本人负责网格过滤（serviceGrid 的 staffId/backupStaffId/本人 gridId，网格编号 BASE-rec 映射 Base 项目档案「所属服务网格」；管理员 aiservice_admin 不限；本人无可识别网格时回退本单服务地址网格），网格准备期与非网格待关联流程一致，complete/change 提交也按同一范围校验。服务地址与项目详细地址匹配改为规范化（忽略空白/标点/大小写）后相等或互相包含（较短方 ≥4 字）：唯一匹配自动选中、多个匹配展示「关联项目建议」列表，所有流程均返回 suggestions/uniqueMatch。关联页「新建项目」弹窗字段与项目列表新建项目一致（项目名称、详细地址并防抖调 /project-association/:id/resolve-project-address 显示省市区与网格、售后责任归属总部/经销商单选、项目指定接单人/经销商与售后接单负责人、备注），地址识别不在本人负责网格内不可提交；创建成功回填并自动选中新项目。

2026-12-22 补充：H5「我的工单」调试任务状态与任务状态下拉统一为图二调试状态集合（待关联子系统、待审批及编码回填、待调试、待客户评价、待审核、已完成）：shared/delivery-source/mobile-task-progress.ts 移除筛选下拉的「待施工完成后办理」；新增 debuggingTaskProgress 供 mobile-work.tasks.ts 使用，并行施工阶段的调试任务不再显示「可与施工并行办理」，改为按 readiness 覆盖后的实际状态显示（无匹配状态时回退「待调试」）。调试执行面板施工阶段就绪提示的「待施工完成后办理」仍保留（debug-readiness.service 非并行分支）。

2026-12-22 补充：编辑工单改为按角色/权限字段级可编辑（shared/delivery-source/ticket-edit-permissions.ts 的 editableDeliveryFields）。GET tickets/:id/fields 返回当前操作人 editableFields；PUT tickets/:id/fields 不再用管理员角色硬门禁，改为逐字段校验（无权字段返回 403），管理角色（aiservice_admin/delivery_manager）可编辑全部字段，施工组/调试主管/调试人员按权限点位、项目负责人/当前施工/调试/协助调试人员按工单关系开放对应字段（服务等级、预期施工时间、施工清单链接、服务地址、项目负责人、运营/使用方、现场联系人及联系方式、施工/调试/协助调试服务商）；终态工单仅管理员可改。编辑面板按 editableFields 渲染可编辑控件，无可编辑字段时只读并提示；项目负责人不再允许手动编辑（已从 DELIVERY_EDITABLE_FIELDS 移除，编辑面板只读展示并提示「根据服务地址自动匹配」，后端非地址变更改动 projectManagerStaffId 返回 400），仅随服务地址变更按网格自动匹配覆盖；运营/使用方在通用保存中按权限可改（无权限仍保留原值）。

2026-12-22 补充：PC 工单详情对已完成/已关闭/已取消工单仍保留服务商「转派」按钮（仅转派按钮，不显示施工审核/外部调试审核）：actionsFor 传入 includeEnded 计算交付角色可见性并只返回 construction:transfer/debugging:transfer；点击后弹窗展示不可派单原因（调试转派取 DebuggingTransferService.blockedReason，协助调试取 assistBlockedReason，施工转派由 delivery-fields.service constructionTransferState 返回「工单已完成/已关闭/已取消，不能转派施工服务商」并同步拦截实际转派）。H5 deliveryProviderButtons 默认仍隐藏结束工单按钮。

2026-12-22 补充：项目/子系统/档案选择下拉的新增入口统一为下拉底部内嵌的「+ 新增项目 / 新增子系统 / 新增运营/使用方 / 新增联系人」按钮（全宽描边），不再在控件外单独放新建按钮：关联项目页项目下拉与子系统下拉（SubsystemAssociationPanel，工单详情子系统弹窗同步）、DeliveryArchivePicker（运营/使用方、联系人，关联页/工单编辑/新建工单同步）、子系统创建弹窗 ProjectSearchSelect、变更项目弹窗（SelectItem 特殊项）、软件授权申请关联项目下拉（antd dropdownRender）；列表页顶部新建项目/创建子系统按钮与项目联系人新增不受影响。

2026-12-22 补充：关联项目页「关联子系统」不再要求网格准备任务（grid-preparation job）——子系统关联服务（subsystem-association.service.ts）在施工节点且状态为 pending_dispatch/pending_construction/pending_accept/accepted/appointed/in_progress/pending_internal_acceptance 时直接允许调整子系统与新建子系统（调试准备补齐路径可见选项），本单项目负责人与当前内部调试服务商在施工阶段也可编辑；验收节点、结束工单及其他状态仍锁定，提示「仅调试准备期或施工阶段允许调整子系统」。

2026-12-22 补充：工单详情「资料与子系统」卡片标题右侧新增「关联子系统」按钮（DeliveryFieldsPanel 只读区 → DeliveryReadonlyFields/DeliveryReadonlyDetails 的 documentsAction），点击打开 SubsystemAssociationDialog 弹窗：复用 SubsystemAssociationPanel（选择本项目子系统、填写车位数/通道数、创建子系统 — 创建后自动加入候选并回填），点击「确定关联」调用 PUT /api/delivery-migrated/delivery/tickets/:id/subsystem-association 保存，成功后刷新 delivery-fields/ticket 等查询，页面「关联子系统」列表随新关联更新。SubsystemAssociationDocument 增加 projectRecordId（服务端 get/save 返回，弹窗用于新建子系统时向 SubsystemCreateDialog 传入项目档案并校验项目归属）；不可编辑时沿用服务端 canEdit/lockedReason 只读展示。

2026-12-22 补充：工单详情「资料与子系统」按钮按是否已关联切换文案：已关联子系统时显示「变更关联子系统」（弹窗标题同步切换），未关联显示「关联子系统」，弹窗均复用 SubsystemAssociationDialog 支持调整已关联子系统、车位数/通道数与新建子系统。变更项目页（ProjectAssociationPage）的 SubsystemAssociationPanel 在选择其他项目档案时也显示「创建子系统」，弹窗按所选目标项目创建（create-options 增加 projectId 参数，create-subsystem 的 subsystemContext 在目标项目与工单当前项目不同时校验 changePermission 与本人负责网格），创建后回填到该项目的子系统候选列表并选中。

2026-12-22 补充：交付工单操作日志改为结构化字段变更记录：新增 shared/delivery-source/ticket-audit.ts（{ summary, changes:[{field,before,after}] } 的构建与解析），TicketTimeline 操作日志统一解析 summary 并在下方逐行展示「字段：前值 → 后值」。已接入的写入点：保存工单信息（delivery-change-log.buildDeliveryFieldChanges，覆盖服务等级/地址/联系人/运营方/时间/人员（姓名）/交底资料/验收附件/施工草稿等）、关联/变更子系统（关联子系统名称与各子系统车位数/通道数）、关联项目完成与变更项目（项目名称、地址、省市区、关联子系统名称等）、运营/使用方保存（关联页与调试页）、维护合同来源信息、施工服务商转派、调试服务商转派与调试交底资料保存；旧的纯文本或仅含 summary 的历史日志保持兼容展示。

2026-12-22 补充：调试执行面板删除重复的「等待审批通过及正式ParkCode回填」准备条件提示块（含刷新准备状态按钮，原 DebuggingReadinessNotice 组件已移除），准备待补齐项统一由「调试准备待补齐：… 前往关联页补齐」区块展示；外部调试人员「调试准备由内部人员补齐后继续办理」提示保留。

2026-12-22 补充：档案选择器 DeliveryArchivePicker（运营/使用方、联系人）文案统一为「新建运营/使用方 / 新建联系人」，选择框下方直接展示新建按钮与提示「可创建，创建后回填到后台【使用/运营方】/【联系人】列表，并自动选中」；工单信息编辑、新建交付工单弹窗、关联项目页与 H5 mobile-delivery-home.html 现场联系人同步。

2026-12-22 补充：关联项目页新建项目统一为页内弹窗（GridAssociationCreate），非网格关联流程不再跳转 /projects；后端 GridAssociationCreateService 经 ProjectAssociationService.archiveCreationContext 支持非网格待办授权与新建项目（不校验网格归属，仅要求地址可识别到已配置服务网格），网格准备期原逻辑不变。其余新建项目入口（项目列表、子系统管理、软件授权申请、子系统关联弹窗）已是弹窗无需调整。

2026-12-22 补充：工单状态/节点流转写入操作日志并由筛选与清晰样式展示——shared/delivery-source/ticket-audit.ts 新增 buildTransitionChanges（按 getTicketStatusLabel 与 DELIVERY_NODE_LABELS 生成「工单状态」「当前节点」前后值），各流转点把状态/节点变更合并进同一次操作日志的 changes（避免重复日志）：ticket-flow updateTicket 返回变更并并入派单/接单/签到/勘察/工序/验收/回访/作废等日志；关联项目完成、关联子系统、施工执行（含审核/客户评价/二维码）、调试各操作、验收提交、调试准备状态更新、施工派单回填、服务商确认回填均在原日志内容中附带 changes。操作日志页签改用新组件 client/src/delivery/legacy/pages/ticket-detail/OperationLogPanel.tsx：支持按操作类型、操作人、操作时间（DateRangeFilter）筛选与重置、显示总数/筛选数；每条日志以操作类型徽标+时间+操作人+摘要展示，字段变更以「字段 / 变更前 → 变更后」表格样式（前值灰底、后值主色底）呈现；TicketTimeline 仅在 view='operations' 时委托该组件，其余执行记录样式不变。

2026-12-22 补充：交付工单详情「调试」页签的执行记录时间线不再展示「调试执行快照」记录（每次调试操作写入的状态快照，已同步记入操作日志），该页签只保留调试执行面板与协助调试工时区块；协助调试区块仅展示协助工时记录，调试执行动作统一在操作日志查看。

2026-12-22 补充：工单信息编辑表单的「施工交底资料」「调试交底资料」纳入字段级可编辑权限（shared/delivery-source/ticket-edit-permissions.ts 新增 constructionProjectLists/debugProjectLists：管理员全量；需施工且为项目负责人/施工组/当前施工人员可改施工交底资料；非无需调试且为项目负责人/施工组/调试组/当前调试人员可改调试交底资料；终态仅管理员）。后端 GET /api/delivery-migrated/delivery/tickets/:id/briefing-options 返回施工/调试交底目录；PUT tickets/:id/fields 取消原「交底资料只能服务商确认回填」硬限制，按解析后的清单比较是否变更，未变更保留原字段（兼容旧单值），变更时校验字段权限并将所选名称归一化为目录中的 name/url，同时回填兼容单值字段 constructionProjectList/Url、debugProjectList/Url；前端 DeliveryFieldsPanel 可编辑时渲染 BriefingChecklistField 复选清单（来源目录），无权限时仍展示只读链接与自动回填提示。

2026-12-22 补充：工单详情「资料与子系统 → 关联子系统」弹窗在工单尚未关联项目（lockedReason=请先关联项目）时给出说明与「去关联项目」入口（跳 /delivery/associate/:id），不再只有一行锁定提示；其它需关联项目前置的页面核查：调试准备待补齐（H5/PC 面板）已有「前往关联页补齐」按钮、项目信息卡与工单信息编辑区有「关联项目」按钮，均无需改动。

2026-12-22 补充：关联项目页首次关联项目时也展示「关联子系统」区块（不再仅变更项目页显示）：选择项目档案后按所选项目加载子系统候选，可单选子系统并填写车位数/通道数，随「确认关联并回填工单」一并保存（POST /project-association/:id/complete 支持 subsystemIds/counts，提交后不再自动全量关联项目子系统）；未选择项目时提示先选择项目；未关联项目前隐藏「新增子系统」入口。

2026-12-23 补充：软件授权申请提交时申请人部门名称改为多级兜底（平台目录 search → 飞书 contact.v3.department.get），取不到时不再阻塞提交（审批表单「部门」字段实际用 applicant_department_ids，不依赖名称）；此前部门对应用通讯录不可见的管理员（如罗劲贤）会被「飞书通讯录暂无申请人部门」拦截。

2026-12-23 补充：后台工单详情/H5 的施工派单弹窗与飞书施工派单页字段统一：施工服务商+施工人员、调试服务商/调试人员（可选，需调试时）、调试交底资料、施工清单链接、施工交底资料；后台提交走同一 ProviderAssignmentService 字段校验。待派单工单通过后台施工派单后自动进入待施工（pending_construction），同步把服务商确认任务置为 complete 并更新飞书卡片为已确认；后续阶段转派保留原状态，仅回填施工/调试资料并通知施工服务商。

2026-12-23 补充：软件授权申请移除「服务单位」字段（表单、shared 校验、licenseVisibility.serviceCompany、选项刷新）；审批表单构建时「服务单位」即使审批定义标必填也不再因空值拦截提交（REMOVED_FORM_FIELDS）；「业务员」「ERP订单明细」在 LICENSE_APPROVAL_HIDDEN_FIELDS 中隐藏不展示（ERP订单明细为审批必填但申请页不填，同样在 REMOVED_FORM_FIELDS 豁免空值拦截）。「软件系统」显示规则：平台功能申请（apply=2）非测试环境也显示；开放平台接口申请（apply=3）测试环境手动选择软件系统（必填提示「请选择软件系统」），正式环境仍由子系统带出且只读。申请详情页不再读取审批定义/展示历史审批字段、流转意见、申请人部门，并删除未使用的 DebuggingReadinessNotice 组件。

2026-12-23 补充：交付工单节点状态统一（shared/delivery-source/node-status.ts 的 deliveryNodeStatuses）：固定施工/调试/验收三行；施工行取施工自身状态（无需施工/待派单/待施工/施工中/待施工客户评价/待审核/已完成/已取消），调试行按 debuggingOwnStatus 调试自身状态（与施工状态分开，不受施工影响，仅四态：待调试/调试中/待客户评价/已完成；无需调试/已取消）：生成客户评价二维码等准备信息不算开始，预约上门、打卡、任务完成记录或调试草稿填写任一内容即进入调试中，提交调试回单后为待客户评价，客户完成评价后为已完成（内部审核不改变调试状态），验收行仅待验收/已完成；TicketSupportService.nodeStatusesFor 批量查调试执行快照、验收任务 job（sysParam delivery-acceptance-task:）与 readiness，填充 TicketItem.nodeStatuses。PC 交付工单列表把「当前节点」「节点状态」两列合并为【当前节点和状态】，每节点换行显示「施工-待派单 / 调试-待调试 / 验收-待验收」；H5 mobileTasks 的施工/调试/验收任务进度取同一份 nodeStatuses，H5 与 PC 状态一致。无需施工、无需调试、无需验收的节点不在 PC 列表【当前节点和状态】列展示（验收要求为 none 时验收状态为「无需验收」并隐藏；shared/delivery-source/node-status.ts 的 visibleDeliveryNodeStatuses）。

2026-12-23 补充：软件授权申请表单「子系统」下拉底部内嵌「创建子系统」入口（弹窗复用 SubsystemCreateDialog，预选当前关联项目并带出服务地址），创建后自动回填子系统列表并选中；SubsystemCreateDialog 支持 initialProject 传入初始关联项目（Base 项目档案 record_id）。

2026-12-23 补充：运营/使用方在创建工单时已填写（如选择现场联系人带出所属单位）后，关联项目页(/delivery/associate/:id)不再展示「运营 / 使用方」区块；提交关联沿用工单已填值（后端 complete 未传 operatorInfo 时回退工单现值），变更项目也不展示该字段。

2026-12-23 补充：客户扫码进入施工/调试客户评价页时，先调用免登录已评价接口（construction `/:id/:token/submitted`、debugging `customer/:id/:token/submitted`）；已评价则直接展示完整已提交评价内容并提示「该工单已提交评价，不能重复提交」，不再进入手机号验证；未评价才展示验证码登录和评价表单。

2026-12-23 补充：关联项目页工单信息、服务商确认/调试转派工单详情弹窗与 PC 工单详情统一：服务商信息区块展示施工/调试服务商、施工清单、施工交底资料、调试交底资料（按施工/调试要求显隐），资料与子系统区块不再重复展示这些字段；H5 我的工单保持同一结构。

2026-12-23 补充：施工派单选项性能优化：ProviderContactDirectoryService 对服务商档案/联系人/员工 Base 目录使用 TtlCache（10s，确保施工管理系统联系人变更尽快生效）并在启动预热，选项接口轻量授权且支持 pageSize（上限 200）；施工派单页一次分页拉取完整选项并预取，输入搜索改为本地过滤，不再逐字请求后端。

2026-12-23 补充：子系统名称自动取「软件系统+软件类型」，创建/编辑弹窗不再手填名称；同一项目下「软件系统+软件类型」组合唯一，创建、编辑、变更项目均校验重复；子系统下拉选项与关联触发器展示子系统名称。

2026-12-23 补充：人员档案与施工管理系统统一维护外部人员：`dly_staff` 新增 `staff_source`（`internal`/`construction_management`）；施工管理系统（服务商档案/服务商联系人）为外部人员唯一最新来源，派单选择、H5 平台登录与手机号验证码登录时按施工管理系统最新联系人（服务商准入通过且角色启用）同步或停用外部档案；同一账号同时存在内部档案与外部联系人身份时内部优先（派单候选人映射到内部人员档案、登录和身份解析走内部档案）；后台人员档案对施工管理系统来源人员只读展示，禁止本地编辑；创建交付工单与 H5 工单详情/按钮的内外部判定按 `staff_source` 而非 `staff_type`。

2026-12-23 补充：施工/调试任务的预约上门时间选择复用 `DateTimePickerDialog` 的三列滚轮样式（日期、小时、分钟，选中行居中高亮，上下灰显）；其余施工到场时间修改、调试出发/到场/签退/回到驻点打卡时间修改及调试补录漏卡时间仍使用日历+时间选择样式。

2026-12-23 补充：交付工单列表新增施工/调试/验收三个独立节点状态筛选（`constructionStatus`/`debuggingStatus`/`acceptanceStatus`），按后端 `deliveryNodeStatuses` 投影后的节点状态码过滤，可与当前节点、当前节点状态条件组合；保留原「当前节点 / 当前节点状态」筛选。

2026-12-23 补充：调试任务【签到】节点强制先出发打卡再到场打卡：后端 `sign` 无 `pendingDeparture` 时拒绝并提示「请先完成出发打卡，再到场打卡」；H5/PC 共用的 `DebuggingExecutionPanel` 未出发时禁用到场打卡并展示提示。

2026-12-23 补充：调试任务已移除【设备调试】节点（含项目设备绑定、调试检查清单、设备模板变更提示与子系统设备台账校验），节点顺序为预约上门→签到→现场核查→客户培训→签退→客户评价；回单只校验现场核查、签到、签退、预约与客户培训。历史调试快照的 `done` 中旧 `devices` 读取时兼容过滤，旧草稿字段/附件保留以兼容历史记录，新任务不再展示或要求。

2026-12-23 补充：未发起软件授权申请时不显示调试节点「待审批及编码回填」，保持待关联子系统并提示「请先发起软件授权」；检测到对应软件授权申请后，未审批通过或未完成正式 ParkCode 回填才显示待审批及编码回填。

2026-12-23 补充：客户评价二维码固定指向独立手机入口应用 app_17m3k7g91jy，不指回有平台前置登录的主应用 app_17jva2s4uvj；手机入口 EMPLOYEE_PORTAL_KEYRING 与主应用对应开放接口密钥须授权 8 条客户评价路由（auth/send、auth/login、construction/:id/:token 与 /submitted、debugging/customer/:id/:token 与 /submitted），否则验证码发送 503、已评价查询 403。

2026-12-23 补充：权限配置页（/permissions）按「角色与权限 → 使用人与角色」组织：先新建角色并配置后台模块和交付工单权限，再搜索飞书账号新增使用人并给单个使用人分配一个或多个角色；使用人权限按所有角色合并生效。服务端 `/api/service-center/permissions/assignments` 聚合各可配置角色成员，`POST /assignments` 按目标角色列表新增/移除成员，`DELETE /assignments/:id` 移除该使用人在可配置角色中的全部成员关系；原 `/roles/:role/members` 接口保留兼容。

2026-12-24 补充：权限配置新增操作日志（应用 PG 表 `dly_permission_audit_log`，记录 actor、操作时间、目标使用人/角色、摘要及结构化 detail），覆盖新建角色、修改角色后台/交付权限、使用人角色分配/移除（含原 `/roles/:role/members` 兼容接口）；`GET /api/service-center/permissions/audit-logs?page=` 分页返回，权限配置页底部展示「操作日志」。

2026-12-24 补充：交付工单列表操作列新增「软件授权申请」入口（仅具备授权申请权限的账号可见），弹窗复用 `LicenseCreateForm` 新建表单，从工单字段自动带入关联项目、正式子系统（含软件系统/软件类型）、销售合同与销售负责人；提交后写入软件授权申请列表并自动发起飞书审批。

2026-12-24 补充：从工单发起软件授权申请时在申请 payload 写入 `source_ticket_id`；交付工单详情「工单信息」页签新增「软件授权申请」卡片，按来源工单展示本单申请列表及审批状态，点击可查看飞书审批节点（无节点时展示申请流转记录）。接口挂载在工单控制器 `/api/delivery-migrated/tickets/:id/license-applications` 与 `/:applyId/progress`，沿用工单阅读权限校验。

2026-12-24 补充：交付工单列表筛选区删除「当前节点」「当前节点状态」字段（仅保留施工状态/调试状态/验收状态三个筛选）；表格列由「当前节点和状态」拆分为「施工状态」「调试状态」「验收状态」三个标签列，直接展示后端 `nodeStatuses` 的 skipped 文案（无需施工/无需调试/无需验收）；非交付工单列表保持原筛选与合并列。

2026-12-24 补充：新增软件授权申请手机端入口 `/delivery/m/license`（`client/src/delivery/legacy/pages/m/licenses/`），支持按编号/子系统搜索、状态筛选、加载更多、查看申请详情（申请信息、车场编码回填、附件、授权结果）与审批进度，复用 `LicenseCreateForm` 的 `mobile` 模式发起/修改申请；PC `/delivery/licenses` 头部「手机端链接」和常用入口「软件授权」「软件授权申请手机端入口」均提供该链接；授权列表接口新增 `keyword` 同时匹配申请编号与子系统名称。

2026-12-24 补充：H5「我的任务」与「我的工单」页头部统一为圆角搜索框（占位「搜索工单号、项目或地址」）+「筛选」按钮，下方为「全部 / 施工 / 调试 / 验收」页签（当前页签绿色文字+短下划线），其余筛选条件收进筛选弹窗；「全部」展示去重后的全部工单并展示各节点状态标签，两页复用 `mobile.css` 的 `.work-search-row` / `.work-node-tabs` 样式。

2026-12-24 补充：H5「我的工单」「我的任务」节点页签展示「全部 / 施工 / 调试 / 验收」工单数量角标，数量随当前搜索与筛选条件联动，角标样式复用 `mobile.css` 的 `.work-node-tab-count`。

2026-12-24 补充：关联项目页（/delivery/associate/:id，含首次关联与变更项目）的「关联子系统」改为选填：不再要求提交前必须选择子系统（项目下有候选子系统也可不选直接提交），区块说明与占位文案标注选填。未关联子系统时工单仍按原流程停在「待关联子系统」，后续可在工单详情「关联子系统」弹窗或再次进入关联页补齐；调试准备待补齐（调试面板/飞书提醒/调试就绪门禁）对关联子系统的要求保持不变。

2026-12-24 补充：手机建单页（mobile-delivery-home.html）「现场联系人」改为输入即展开的下拉选项：调用后台联系人档案接口按姓名/电话模糊搜索（250ms 防抖），下拉底部提供新建联系人，创建后自动回填姓名与电话并同步刷新联系人列表；"档案选择"按钮同步切换该下拉，现场联系人联系方式保持可编辑。

2026-12-24 补充：调试准备与就绪校验不再要求关联子系统（仅需关联项目 + 运营/使用方；覆盖上一条「调试准备对关联子系统要求保持不变」）：debug-preparation 缺失项不再列关联子系统；debug-readiness 未关联子系统不再阻断（已关联子系统时仍逐项校验软件授权申请与正式 ParkCode 回填）；施工完成进入调试、调试操作后的默认状态为 pending_debugging（待调试）；工单缺失字段（delivery-fields）与调试执行面板「调试准备待补齐」不再列关联子系统；关联项目 complete 后立即 reconcileTicket，未选子系统也能推进到待调试；飞书补齐提醒/执行工单卡随同一准备判定口径。

2026-12-24 补充：软件授权常规延期（apply=0、resign_type=1，不限软件类型）审批必填「项目信息及车场编码」在未另选其他延期子系统时，由当前主项目名称与所选子系统正式业务系统ParkCode自动生成一行；缺少正式车场编码时提交前明确提示先「编辑子系统」补充业务系统ParkCode；其他延期子系统快照对所有常规延期仍按正式Base来源校验并保留。

2026-12-24 补充：手机建单页（mobile-delivery-home.html）新增「运营/使用方」字段并接入后台运营/使用方档案下拉：支持按主体名称模糊搜索（250ms 防抖）、下拉底部新建运营/使用方（名称必填、地址选填）并在创建后回填且同步刷新列表；选中现场联系人时仍按联系人所属单位自动带出运营/使用方，也可在下拉中另行选择或新建，提交值取该字段文本。
