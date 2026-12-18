# 调试到访 03 补卡、04 协助工时开发交接

2026-12-16，在指定集成树 `feat/debug-visit-records-integration`、HEAD `82980ea` 的01/02工作基础上增量开发。两票已通过本地隔离验收。保留既有暂存区，03/04修改留在工作区。未提交、未推送、未发布。

## 页面和权限

- H5本人任务和旧详情复用调试面板。正式办理人从对应到访下补写漏卡实际时间和原因。已出发漏到场时沿用出发时的到访编号，手工到场的经纬度为空。已有自动卡保持原样，已有到场更正历史继续显示。对人工记录再次更正时保留上次值、当次值、操作人和服务器登记时间。校验实际时间与同趟、相邻趟已知节点的顺序，允许跨天。已提交到访继续锁定。
- 当前指派的协助人通过该单的本人任务登记工时，服务器从登录用户匹配启用的人员档案和该单协助字段。每人每趟最后一次登记是现值，更正前各次记录可查。新协助人只能读写本人工时。专用接口使用严格字段校验、请求标识、事务及工单版本，不修改任务进度、费用或正式人员资料。
- 按本次用户明确指令收紧04票原有阅读范围。普通正式调试人和客户均看不到内部工时。双角色本人可作为实际指派协助人查看自己的记录。通过已鉴权的管理轨迹、审核入口可只读查看。通用工单详情在服务端过滤内部工时明细。
- 新接口位于 `POST /api/delivery-migrated/debugging/tickets/:id/makeup` 与 `POST /api/delivery-migrated/debugging/tickets/:id/assist-hours`。按原工单执行记录持久化，无新增数据表。

## 本次改动文件

```
shared/delivery-source/debugging-execution.ts
server/modules/delivery/legacy/modules/ticket/debugging-execution.controller.ts
server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts
server/modules/delivery/legacy/modules/ticket/mobile-work.tasks.ts
server/modules/delivery/legacy/modules/ticket/ticket-support.service.ts
client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel.tsx
client/src/delivery/legacy/pages/m/components/DebuggingVisitHistory.tsx
client/src/delivery/legacy/pages/m/components/VisitRegistration.tsx
tests/debug-visit-records.test.cjs
scripts/check-debugging-inspection-service.cjs
scripts/check-amap-checkin.cjs
.scratch/debug-visit-records/qa/boundary.tsx
.scratch/debug-visit-records/qa/run.mjs
.scratch/debug-visit-records/qa/registration.js
.scratch/debug-visit-records/qa/check-03-04.mjs
.scratch/debug-visit-records/results/03-04-*
```

共享文档增量登记本地总基线 `.workbuddy/tasks/艾服务-需求流程基线.md` 和 `D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html`。规格文件在 `ais-debug-record-spec/aiservice-src/.scratch/debug-visit-records/`。

## 可复验的证据

| 范围 | 结果 | 同目录证据 |
| --- | --- | --- |
| 专项服务 | 9/9，覆盖两次到访、原始定位保留、人工到场无坐标、跨天、时间逆序和错误到访拒绝、重复并发、提交锁定、正数校验、工时更正与转派 | `03-04-service.txt` |
| 既有服务与门禁 | 调试真实服务85项断言、调试节点、任务操作、AMap及子系统来源通过。任务路由、调试要求及转派相关25/25 | `03-04-debugging-inspection-service.txt`、`03-04-routing.txt`、`03-04-checks.json` |
| 03/04页面和HTTP | 7个独立浏览器场景。首趟补录到场、签退和跨天回驻点，第二趟补出发并保留自动到场。协助人填报、另一窗口先保存、旧表单冲突后回读再确认，历史值为1.5、1.75及2小时，现值为2。普通调试人读取隐藏且代填被拒；管理、审核只读，客户仅得确认摘要，非本单人员被拒 | `03-04-dom-http.json` |
| 01/02页面回归 | 实际React面板两趟、三次保存及附件逐字节回读，保存/签退失败、取消与重开，H5、PC和审核4个场景全部通过 | `03-04-regression-dom-http.json` |
| 通用详情 | 用真实工时服务写出的执行记录进入通用详情序列化，校验返回中的工时及说明均已移除 | `03-04-detail-privacy.txt` |
| 工程 | 服务端和客户端类型检查、全库Oxlint、Stylelint、Nest与Vite构建均退出0，Vite有既有配置和包体积提示 | `03-04-checks.json` 和对应 `03-04-*.txt` |

在此工作树运行 `node .scratch/debug-visit-records/qa/check-03-04.mjs`，再运行 `node --test tests/delivery-task-routing.test.cjs tests/debugging-transfer.test.cjs tests/debug-required-source.test.cjs`。页面复验命令为 `node .scratch/debug-visit-records/qa/run.mjs --registration` 和 `node .scratch/debug-visit-records/qa/run.mjs`。

## 交接边界

验证使用专用无头 Edge、真实 React DOM、回环 HTTP 和业务服务。专项页面请求经过实际 Controller 方法，身份由隔离 HTTP 会话注入，人员档案和数据库由内存适配器提供；生产飞书登录、真实不同账号、PostgreSQL、真机定位及生产业务写入待部署后实测。未使用系统输入设备。审核与管理读取沿用已有鉴权，未独立验收企业角色配置。

开发期间只读查询线上 finished release `7719794544927755279` 对应 `bc15b7a`。本会话直接 fetch 受本机 Git 凭据助手缺少子命令影响，共享远端引用已由并发会话推进到 `81fdca1`，比指定 HEAD 多24个提交。其中 `debugging-execution.service.ts` 与本批重叠，主会话合入时须逐段核对并复测。05客户评价分支和06整体联验仍按专项派单跟进。在线基线未同步。
