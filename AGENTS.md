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

2026-12-22 补充：关联项目变更后推送按节点与状态执行——待关联项目首次关联推送项目负责人；待施工派单只更新原工单与已发卡片，不推送施工人员；待施工通知已派单的施工、调试负责人；待关联子系统通知项目负责人核对新项目资料；待调试审批阶段不可变更项目；待调试（尚未实际执行）通知当前调试负责人；已接单、已预约仅在确需纠错时通知受影响人员；已完成、已关闭、已取消仅管理员可纠错且不推送。
