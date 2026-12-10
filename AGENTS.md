# UI development conventions

子系统管理与项目档案子系统必须共用 SubsystemCatalogService，唯一来源为艾服务Base子系统档案；两个入口当前只读，合同和授权缺失值不得猜填。禁止重新接回 dly_service_subsystem。发布构建须通过 scripts/check-subsystem-source.cjs；变更这一业务约定前需用户明确确认。详见 docs/subsystem-catalog.md。

Use the app_17jva2s4uvj application canonical components in client/src/components/ui for migrated delivery pages. Legacy Input/Button/Label exports delegate to these canonical components; do not reintroduce duplicate styles. Filter controls use a consistent 36px height, full column width, labels above controls, responsive grid and primary Query plus secondary Reset buttons. Date ranges reuse components/filters/DateRangeFilter with an accessible name and Chinese calendar. Creation date is the first filter; its empty state has no format hint. Sales owner filtering uses a text input and the salesName query parameter; preserve salesUserId for older clients. Do not replace business filter semantics with client-side pagination filtering.

The application code is app_17jva2s4uvj. Publish only after checking changed code and verify release commit/status. Use CLI; do not occupy the user's mouse. Update D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html when interactions change. Do not change workflow fields or statuses as part of visual cleanup.
2026-12-09新增流程覆盖：项目关联成功且需施工时，服务商改由施工调试服务商确认群填写后回填。卡片仅跳转真实表单，提交成功才变为已确认。详见docs/delivery/provider-assignment.md；项目关联原私聊链路保留。
