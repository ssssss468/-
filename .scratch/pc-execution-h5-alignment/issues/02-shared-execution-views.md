# 02 轨迹执行区对齐最新 H5 并共用展示

**What to build:** 工单轨迹的施工、调试和验收执行区，与最新 H5 展示同单适用的步骤、资料、附件、进度及历史。后续 H5 相关变更能通过共用展示同步到 PC。

**Blocked by:** None (can start immediately).

**Status:** in-review

Execution: published-live-feature-verified

- [x] 列出 PC 与最新 H5 三类执行展示的差异及两端合法权限。
- [x] 施工、调试、验收采用共用执行组件或展示子组件及状态规则，替换独立旧施工快照并消除重复资料。
- [x] 适用、无需、未开始、执行中、已提交、退回和完成状态均正确，历史到访和附件保留。
- [x] 只读 PC 不出现执行填写、签到、上传及提交操作，不产生定位、相机和写入副作用。
- [x] 原有合法审核入口可用，服务端继续拒绝越权请求。
- [ ] 以同单 PC/H5 页面实际操作和回读验证一致性，错误态与空态可区分。
- [x] 支持桌面和手机布局，H5 现有办理和未保存资料保护不退化。
- [x] 此票可独立演示执行展示，派单面板迁移由 01 完成。

## Comments

### 2026-12-16 · 隔离实现与验证

**差异清单**

- 施工：PC 原先复用 H5 `BriefingPanel`，但资料区使用独立 `DeliveryExecutionSnapshot`；该快照只覆盖预约、签到、部分草稿文件、随工记录和进度，缺少 H5 的完整节点步骤、需求份数、提交记录、审核原因、多次提交和客户验收状态。TicketTimeline 另用 delivery fields 重复渲染“已保存的施工资料”。现已用 H5 `ConstructionExecutionPanel readOnly` 替换旧快照和重复草稿区，交底继续用 H5 `BriefingPanel readOnly`。
- 调试：PC 原已复用 H5 `DebuggingExecutionPanel readOnly`。本票将其纳入同一编排层，保留多次到访、签到签退附件、审核退回、节点进度和回程打卡展示。`DebuggingAssistPanel` 是派单入口，按票 01 边界未迁移、未改动。
- 验收：PC 原先只显示执行日志，没有渲染 H5 的验收任务、要求、办理人、附件、备注、提交时间和完成态。现已复用 H5 `AcceptanceExecutionPanel managerView readOnly`。
- 适用规则：施工按 `needConstruction`，调试按 `dispatchMode`，独立验收按 delivery fields 的 `acceptanceRequirement`。`false/none`、`offline_ours`、来源未确认和来源读取失败分别有明确空态或错误态，不再把“无数据”伪装成无需或缺失。
- 权限：PC 继续走 manager/管理查看接口，未改服务端权限、审核接口、工单状态机或通知规则。施工、调试审核页原有入口保持不变；PC 轨迹页只读，不提供执行填写、签到、上传、提交、客户代确认或重新生成写入二维码动作。

**实现方式**

- 新增 `client/src/delivery/legacy/pages/ticket-detail/DeliveryExecutionPanels.tsx`，集中编排施工/调试/验收共用组件、适用状态、加载失败、重试和只读回显。
- `TicketTimeline.tsx` 不再调用 delivery fields 拉施工草稿，不再渲染旧施工快照；三类分类统一走共用执行编排层。
- 删除 `DeliveryExecutionSnapshot.tsx`，消除 PC 施工快照和重复资料副本。
- `ConstructionExecutionPanel.tsx` 在 locked/readOnly 状态下把随工记录和进度从禁用输入框改为纯文本回显，H5 只读视图同步受益；可编辑 H5 流程、暂存、提交和未保存保护逻辑未改。
- 验收任务只在 delivery fields 读取成功且要求为 `online` 或 `offline_customer` 时请求 manager 接口；`none` 与 `offline_ours` 不发起独立验收请求。

**验证**

- 环境说明：`npm` 未注册，全部命令直接使用仓库内 node_modules；fixture 使用 `SHARED_EXECUTION_PORT=5200` 的本地隔离服务，无生产请求、账号、通知或写入。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json` 通过。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json` 通过。
- `node node_modules/oxlint/bin/oxlint . --quiet` 通过。
- `node --test tests/construction-upload-save.test.cjs` 通过（1 passed）。
- `$env:NODE_ENV='production'; node node_modules/vite/bin/vite.js build --config vite.config.ts` 通过，完整前端构建成功。
- `node client/ui-tests/shared-execution-fixture.cjs` 启动隔离夹具后，运行 `ego-browser nodejs` 执行 `client/ui-tests/shared-execution.ego.mjs`，16 组断言全部通过。覆盖施工已提交/执行中/未开始/无需/加载失败，调试完成/退回/未开始/无需，验收未开始/完成/无需/我方模板/来源失败/403，多次到访、附件、历史、只读保护、无横向溢出，以及 `window.posts=0`、`window.puts=0`、无 file input、无 `CheckinAction` 挂载。
- 窄屏证据：`client/ui-tests/shared-execution-375.png`。

**边界**

- 以上是隔离 DOM/协议验证，不是生产验收；同单真实 PC/H5 双角色接力、生产权限回读和真实附件回读仍待验收，因此对应检查项保持未勾选。
- 派单面板迁移属于票 01；轨迹中的 `DebuggingAssistPanel` 本票未删除或迁移。
- 未修改服务端接口、权限校验、状态机、审核权限或通知触发。生产端完整验收仍需按真实角色执行。

### 2026-12-16 · 集成验证

- 已在 `ais-pc-execution-integration` 基于最新远端 `019e664` 与票 01 合成。轨迹页按新实现移除 `DebuggingAssistPanel`，施工/调试/验收统一走 `DeliveryExecutionPanels`；旧施工快照已删除。
- 集成树共用执行 DOM 回归 16/16 通过，覆盖施工已提交/执行中/未开始/无需/失败、调试完成/退回/未开始/无需、验收未开始/完成/无需/我方模板/来源失败/403、多次到访与附件、只读无写入和 375px 布局。
- 双端 TypeScript、Oxlint、Nest/Vite 构建、施工上传、调试要求、调试转派、任务路由相关 26 项测试通过。仍未做生产同单真实角色接力或真实附件回读。

## 2026-12-16 真实工单联验结果

本次功能联验已通过。SC-202612-063在既有苏柳方身份下完成H5暂存重开、PC同单回读、详情协助派单和真实附件上传下载。测试新增备注与工单附件引用已恢复。施工、调试、管理查看由该账号合法兼任，未假扮其他账号。验收要求与办理人只读回显正确。详情通知真实发苏柳方一次，生产队列sent。原完整工单的现场完工、审核与客户确认尚未验收，不作为本次页面改动已通过结论。逐项证据见verification.md及live-*.json。

最终发布保留施工清单、协助两段派单、跨天暂存及授权全部已上线增量。旧随工仅在共用组件的只读历史区保留。真实附件失败自主新增04票并修复，新旧图片实际返回image/png。工程27项、85项调试服务、任务与来源门禁、11项派单和16项执行DOM通过。

正式release7719791595474472143 finished @82980ea，error_logs=[]。正式域名页面复测通过，版本完全一致，附件缩略图真实加载，H5暂存历史1→2，PC回读同次记录。见published-verification.json。
