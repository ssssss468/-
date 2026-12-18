# 执行模块修复与验证

Status: ready-for-agent
Execution: implemented-verified-pending-integration

最初基点为4730e05，最终已前移至`ea52049b2801897114591fbabf2e780395a19e9d`。工作树 `C:/Users/AZP-G0568/.codex/worktrees/ais-readiness-execution/aiservice-src`。本批承接上线核查01/02/03三票。EX-01至EX-04完成增量修复，EX-05已由最新并发提交解决，使用其实际客户评价名称和ready契约验证。源码及测试尚未提交，交由主会话增量合并。

## 源码变更

| 文件 | 修改 |
|---|---|
| `client/src/delivery/legacy/pages/m/MyWorkPage.tsx` | 本人可见任务按显式 task、有效 category、首个未完成任务选取。列表依据筛选生成指定任务链接，切换同步 URL，query-only navigation 生效。失效 task/category 明示，返回保留筛选。验收接入现有离开保护。 |
| `client/src/delivery/legacy/pages/m/MTicketPage.tsx` | 旧交付入口重定向保留查询参数。mobile-work 失败仅允许明确的非交付单沿用旧详情，交付显示错误和重试。移除旧交付施工/调试执行面。查询失败隐藏旧缓存详情。 |
| `client/src/delivery/legacy/pages/m/components/AcceptanceExecutionPanel.tsx` | 按工单与管理访问身份隔离草稿组件。本地输入与编辑起始版本独立，刷新保留 dirty。冲突展示服务器资料，用户明确核对后保留填写或确认重载。409主动回读，版本未核对前禁止保存。使用既有 busy/unsaved guard。逐附件保存成功引用，部分失败可恢复。失权刷新保留草稿并停止写入。 |
| `scripts/check-task-actions.cjs` | 验收静态动作夹具补齐新增的编辑基线state，其余按最新ea52049原断言保留。 |

并发核对记录如下。

- 最新ea52049已修正节点状态和准备草稿断言。本批保留其施工客户评价新增状态、真实评价文案、无验收要求时的独立评价展示及软件系统模板测试。
- 最新ea52049的`DebuggingAcceptancePage.tsx`、调试服务及共享调试模型已包含客户评价ready和软件系统模板，本批最终不修改这三个文件。
- MyWorkPage同时保留最新客户端首页返回入口和用户已要求的身份展示精简。

## 实际验证

首轮旧代码红灯记录在 `red-result.json`。入口 category、列表链接、query-only navigation、旧重定向参数、交付失败fallback、验收刷新、离开、部分上传和二维码就绪均复现失败，非交付入口兼容通过。首轮409仅验证保留值，最终回归已加强明确恢复与保存版本断言。

最终 `qa/browser-result.json` 全部15组通过。运行真实 MyWorkPage、MTicketPage、AcceptanceExecutionPanel、DebuggingAcceptancePage，由实际 AcceptanceExecutionService 及 DebuggingExecutionService 处理受控 HTTP。施工/调试重型内容子面板、平台身份、定位、消息及对象存储为隔离边界。本票没有改动施工/调试业务面板，实现处仍复用真实组件。

DOM验证全部使用 ego-browser 的 DOM 页面脚本和请求，没有系统鼠标、窗口焦点或键盘输入操作。已关闭本次测试页面。

| 验证 | 结果 |
|---|---|
| 类别选择、切换URL、调试筛选列表、查询参数变化、失效任务、缺省任务与显式任务优先级 | 通过 |
| 旧交付参数保留、交付拒绝重试、售后旧入口 | 通过 |
| 验收未保存备注经历远端版本变化 | 保留原值并显示冲突 |
| 切换任务、继续填写、返回列表、确认放弃 | 通过 |
| 上传忙碌时切换任务 | 阻止切换，上传成功后可继续 |
| 第一份成功、第二份失败、成功附件暂存 | 成功引用保留且存储无重复上传 |
| 真正服务端409、保留字段、禁止覆盖、明确继续后保存 | 通过，revision按预期到2 |
| 原调试token回单前、回单后、客户确认、审核退回、重新回单 | 页面及实际服务状态匹配，token保持 |
| 提前验收暂存、PC只读、转正式验收、重开同值 | 通过 |
| 验收子查询403、保留本地输入、关闭写入、权限恢复后续填 | 通过 |

`qa/service-result.json`为55项真实服务断言，包括原token生命周期、非法token、早期提交拒绝、409、两种独立验收方式、管理只读投影、准备资料转正式提交与幂等。

工程与既有服务回归结果如下。

- 双端 TypeScript 检查通过。
- 4份改动业务/脚本文件的Oxlint通过。
- 最新Nest服务205文件编译通过。
- 最新`scripts/check-debugging-inspection-service.cjs`213项断言通过。
- 最新`scripts/check-debugging-customer-page.cjs`13项页面断言通过。
- 最新`scripts/check-construction-customer-evaluation.cjs`13组真实服务场景通过。
- 最新`tests/software-system-debug-template.test.cjs`12项通过，包括模板快照、历史附件、方案变化和正式回单。
- 更新的 `scripts/check-task-actions.cjs` 全部通过，覆盖真实交底、施工预算、提交、审核及历史。
- 更新的 `scripts/check-node-states.cjs` 全部通过。
- `git diff --check` 通过。

## 可复跑命令

在本工作树根目录执行。测试依赖现有 node_modules，本地 junction 指向当前主仓库依赖。

```powershell
node .scratch/release-readiness-execution/qa/services.cjs
node scripts/check-debugging-inspection-service.cjs
node scripts/check-task-actions.cjs
node scripts/check-node-states.cjs
node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json
node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json
node node_modules/@nestjs/cli/bin/nest.js build
node tests/software-system-debug-template.test.cjs
node scripts/check-debugging-customer-page.cjs
node scripts/check-construction-customer-evaluation.cjs
```

DOM套件分开启动服务和运行浏览器脚本。

```powershell
node .scratch/release-readiness-execution/qa/server.mjs
```

另一个终端执行，import路径可替换为合入后的该文件绝对路径。`browser.mjs` 使用自身目录读取 origin 和保存结果，测试服务也只监听 localhost。

```powershell
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-readiness-execution/aiservice-src/.scratch/release-readiness-execution/qa/browser.mjs')"
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-readiness-execution/aiservice-src/.scratch/release-readiness-execution/qa/finish.mjs')"
```

## 验证边界

本批尚未生产发布，没有生产业务写入、真实文件上传或消息发送。正式多账号收卡、真实手机、现场定位与完整交付闭环仍需按主验收台账办理。生产只读回查及整体构建由主会话整合后执行。

冲突恢复中“保留本次填写，按新版本继续”是本次实现采用的交互决定。界面先展示服务器附件与备注，用户明确选择后才能使用新 revision 保存本地资料。未选择前保持原编辑版本并禁用提交，避免后台静默覆盖。
