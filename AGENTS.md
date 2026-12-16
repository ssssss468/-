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

子系统管理与项目档案子系统共用SubsystemCatalogService，唯一来源为艾服务Base子系统档案。子系统归属项目，不直接关联合同。2026-12-16用户已确认并授权限定创建及历史编号/软件系统整理，子系统管理提供创建弹窗，通用编辑删除仍关闭，不恢复dly_service_subsystem主档。编号由共享持久化流水生成，旧名称、record_id及工单授权关联保留。同项目同软件允许多条，解决方案单选选填，设备调试模板按软件系统选择。发布构建通过scripts/check-subsystem-source.cjs，详见docs/subsystem-catalog.md与docs/delivery/subsystem-create.md。

2026-12-16全模块核查覆盖：工单内新建子系统共用SubsystemCreateService、正式编号及同一创建弹窗，仍按本单人员、正式网格、项目、阶段和revision授权，新建后明确保存关联。19票及最终发布7719907156266372072 @06e26ce、43路由/17域覆盖、58测试及生产回读见.scratch/release-readiness/verification.md。PC/服务商/关联/本人/手机共同详情、任务入口、验收草稿、授权筛选分页及目录镜像兼容均已整合；真实业务接力与外部契约边界见coverage.md。

每次提交与发布前必须获取远端最新代码和线上 finished release 的 commit，基于最新版本增量修改，并核对拟发布提交相对线上 commit 的完整差异，确保此前已发布功能不被覆盖。保留他人提交；发现并发更新时重新合入、核对和验证，禁止用旧版本整文件覆盖或强推。记录本次比较的线上 commit、拟发布 commit 和差异范围。

Use the app_17jva2s4uvj application canonical components in client/src/components/ui for migrated delivery pages. Legacy Input/Button/Label exports delegate to these canonical components; do not reintroduce duplicate styles. Filter controls use a consistent 36px height, full column width, labels above controls, responsive grid and primary Query plus secondary Reset buttons. Date ranges reuse components/filters/DateRangeFilter with an accessible name and Chinese calendar. Creation date is the first filter; its empty state has no format hint. Sales owner filtering uses a text input and the salesName query parameter; preserve salesUserId for older clients. Do not replace business filter semantics with client-side pagination filtering.

The application code is app_17jva2s4uvj. Publish only after checking changed code and verify release commit/status. Use CLI; do not occupy the user's mouse. Update D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html when interactions change. Do not change workflow fields or statuses as part of visual cleanup.
2026-12-09新增流程覆盖：项目关联成功且需施工时，服务商改由施工调试服务商确认群填写后回填。卡片仅跳转真实表单，提交成功才变为已确认。详见docs/delivery/provider-assignment.md；项目关联原私聊链路保留。

2026-12-10覆盖：施工和调试可指定同一人员，兼任时H5按双方任务并集授权。无需施工需调试在关联项目后、需施工需调试在进入待施工后，向实际调试服务商个人推送具体工单。调试完成后的线上验收由苏柳方上传资料，客户模板由四级服务地址匹配的项目负责人办理；提交成功才变更已完成。PC/H5复用验收任务及权限，保存不推进，普通编辑不得覆盖任务附件。详见docs/delivery/acceptance-execution.md及最新HTML。
