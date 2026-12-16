# 01 调试派单与转派移到工单信息

**What to build:** 有权限人员在 PC 同单“工单信息”查看调试服务商、填写协助服务商、补发调试通知及发起内部或外部转派。工单轨迹保留执行内容。

**Blocked by:** None (can start immediately).

**Status:** in-review

Execution: published-live-feature-verified

- [ ] 截图中的完整派单面板迁入工单信息，同单数据回显、加载失败和重试可用。
- [ ] 工单轨迹不再呈现协助派单、通知补发和转派填写入口。
- [ ] 按现有权限完成协助填写和内外转派，保存、刷新重开后 PC/H5 回读一致。
- [ ] 保留无权限、失效版本、防重和既有通知语义，打开或切换页签不发送消息。
- [ ] 按当前无需线上推送约定验证，不为入口迁移实发生产消息。
- [ ] 同步相关文档并留存页面操作及业务回读证据。

## Comments

### 2026-12-16 · 本地开发与隔离验证

**改动**

- PC 工单详情已在 `TicketDetailPage.tsx` 的“工单信息”页签、`DeliveryFieldsPanel` 之后挂载共用 `DebuggingAssistPanel`。保留原调试服务商、协助调试服务商、协助提交、补发通知、内部转派和外部转派展示与接口语义。
- `TicketTimeline.tsx` 调试分类已移除派单面板，只保留 `DebuggingExecutionPanel readOnly` 执行展示。执行记录和历史数据未删除。
- `DebuggingAssistPanel.tsx` 读取失败增加“重试读取”；协助提交成功后刷新 `debugging-transfer` 文档版本。该共用修正也作用于 H5，用于避免 assist 提交推进工单 revision 后，嵌套的内部转派仍携带旧版本提交。H5 派单入口位置未改。
- 外部流转说明已新增 `dispatch-details-tab-20261216` 章节，明确该改动当前是本地候选、未提交、未推送、未发布。

**验证**

- `git diff --check` 通过；改动源码范围只有 `TicketDetailPage.tsx`、`TicketTimeline.tsx`、`DebuggingAssistPanel.tsx`。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json` 通过。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json` 通过。
- `node node_modules/oxlint/bin/oxlint . --quiet` 通过，无新增 warning。
- `NODE_ENV=production node node_modules/vite/bin/vite.js build --config vite.config.ts` 完整前端构建通过（6381 modules transformed）。构建既有 chunk size 和 dynamic import warning 未计为本票新增问题。
- 隔离夹具：`node .scratch/pc-execution-h5-alignment/dispatch-details-fixture.cjs`，本地端点 `http://127.0.0.1:5199`。Ego DOM/协议脚本：`dispatch-details-verify.mjs`。结果见 `results/dispatch-details-verify.json`，11/11 通过。
- 夹具证据确认：打开和切换页签只有 `GET assist-debug` 与 `GET transfer`，`POST=[]`；协助提交一次 POST 且回读 revision 4、协助人“李协助”；提交按钮随后禁用，无重复 POST；补发 POST `/reassign-notify` 且 body 为空；内部转派 POST `revision=4, staffId=debug-c`；外部转派 POST `/transfer/external`；无权限场景无控件且 `POST=[]`；读取失败后重试恢复面板。

**边界**

- 本地 `origin/main` 相对基准 `c3bc4ef` 已有 5 个新提交，但均未触及本票修改的三个源码文件。实时 `git fetch` 因仓库凭据助手找不到 `lark-cli` 失败；主会话合并前需重新 fetch 并取最新 finished release。
- 本验证使用本地 React 页面夹具和受控 HTTP fixture，没有生产请求、真实账号、真实定位、文件上传或生产飞书消息；不能写成生产验收。
- 服务端接口与权限、冲突、通知队列逻辑未改。真实角色权限拒绝、409 版本冲突后的服务端刷新重提、PC/H5 真实保存回读与通知送达仍未实测。
- 因面板从调试筛选迁移到工单信息，打开交付工单详情会读取派单/转派信息；这是只读请求，权限仍由服务端控制。若接口读取失败，面板显示错误与重试，不影响工单字段信息加载。

### 2026-12-16 · 集成验证

**改动**

- 已在 `ais-pc-execution-integration` 基于最新远端 `019e664` 与票 02 合成一版。派单面板只保留在 PC 工单详情“工单信息”；轨迹页调试分类只加载共用执行展示。
- 集成夹具补充 `DeliveryExecutionPanels`、施工和验收组件边界，确保新轨迹结构也被回归覆盖。

**验证**

- 集成树客户端与服务端 TypeScript、Oxlint 通过；Nest 与 Vite 生产构建通过；施工上传、调试要求、调试转派、任务路由相关 26 项测试通过。
- `dispatch-details-fixture.cjs` + `dispatch-details-verify.mjs` 在 `http://127.0.0.1:5199` 通过 11/11：详情挂载、开页只读、轨迹无派单控件、页签切换无写入、协助一次提交回读、重复提交禁用、补发/内外外转派端点、无权限只读和读取失败重试。
- 结果登记在 `results/dispatch-details-verify.json` 与 `results/integration-verify.json`。仍未做生产真实角色、真实通知、409后服务端重提和 PC/H5 生产回读。

## 2026-12-16 真实工单联验结果

本次功能联验已通过。SC-202612-063在既有苏柳方身份下完成H5暂存重开、PC同单回读、详情协助派单和真实附件上传下载。测试新增备注与工单附件引用已恢复。施工、调试、管理查看由该账号合法兼任，未假扮其他账号。验收要求与办理人只读回显正确。详情通知真实发苏柳方一次，生产队列sent。原完整工单的现场完工、审核与客户确认尚未验收，不作为本次页面改动已通过结论。逐项证据见verification.md及live-*.json。

最终发布保留施工清单、协助两段派单、跨天暂存及授权全部已上线增量。旧随工仅在共用组件的只读历史区保留。真实附件失败自主新增04票并修复，新旧图片实际返回image/png。工程27项、85项调试服务、任务与来源门禁、11项派单和16项执行DOM通过。

正式release7719791595474472143 finished @82980ea，error_logs=[]。正式域名页面复测通过，版本完全一致，附件缩略图真实加载，H5暂存历史1→2，PC回读同次记录。见published-verification.json。
