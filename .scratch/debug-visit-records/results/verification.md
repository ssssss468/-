# 调试逐次记录 01、02 开发交接

2026-12-16。从指定规格树 fetch 后的 origin/sprint/default 建立分支 `feat/debug-visit-records-01-02`，HEAD 为 `862efb32379825c86a96b0e1cf67789c9e62d0e8`。开工查询最新 finished release 为 `7719786702973897665`，commit `5bd7a30`，error_logs 为空。开发树仅有本地修改，未提交或发布。

## 实现与影响面

- H5「我的工单」、旧详情、PC 调试执行面板与调试审核共用同一展示。历史从数据库实际 save 执行记录投影，每条关联保存人员、时间、说明、当时任务状态、字段及附件。新记录也保留当时引用的施工检查清单。同次明确保存追加记录，网络重试复用请求标识。签退后历史可展开，审核退回后继续保留。
- 开启新到访可以先定位出发，也可直接到场。每趟记录服务端时间和定位，签退后即可回驻点。再次出发或到场会进入下一趟，上次漏记的回程保持缺项。回单后的最后一趟允许完成签退/回驻点，不能修改累计业务资料。旧单缺出发时保持缺项，旧回程能够从唯一到访或原执行记录证实时才归组。
- 页面有两种保存入口。填写说明后可单独保存进度，也可直接暂存后签退。同一份已经保存的内容再次打开签退对话框可以继续签退，修改说明再次明确保存会产生独立快照。历史附件继续从保存当时的链接读取。

## 改动清单（相对开发树根目录）

```
shared/delivery-source/debugging-execution.ts
server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts
client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel.tsx
client/src/delivery/legacy/pages/m/components/DebuggingVisitHistory.tsx
scripts/check-amap-checkin.cjs
scripts/check-debugging-inspection-service.cjs
scripts/check-debugging-node-interactions.cjs
scripts/check-task-actions.cjs
tests/debug-visit-records.test.cjs
.scratch/debug-visit-records/qa/boundary.tsx
.scratch/debug-visit-records/qa/panel.tsx
.scratch/debug-visit-records/qa/journey.js
.scratch/debug-visit-records/qa/run.mjs
.scratch/debug-visit-records/results/build.json
.scratch/debug-visit-records/results/service.txt
.scratch/debug-visit-records/results/dom-http.json
.scratch/debug-visit-records/results/vite.log
.scratch/debug-visit-records/results/verification.md
```

开发树外追加了总基线中的本地开发进度，更新了 `D:/chatgpt数据/outputs/艾服务-页面字段与流转说明.html`，并在原规格树的 `.scratch/debug-visit-records/results/01-02-development.md` 放置了本报告索引。

## 验证结果

- 服务专项 6/6，既有调试服务 85 项断言通过。覆盖相同请求串行及并发重试、同 revision 不同操作并发冲突、A/A2/B 三份快照、两次四点、后续移除附件、旧回程可证明归属及不确定归属、旧保存缺说明、审核退回、越权拒绝、回单锁定与最后一趟行程收尾。`service.txt` 另含任务节点、任务按钮、子系统来源与高德定位错误处理回归结果。
- `node .scratch/debug-visit-records/qa/run.mjs` 运行实际 React 面板、审核页面、浏览器 DOM 和 HTTP 请求，连接实际调试服务逻辑。隔离工单由首次出发起步，第一趟保存 A 后取消签退、修改后保存 A2，再签退/回驻点；第二趟移除 A 附件，上传 B 附件并暂存、签退和回驻点。重开 H5、PC 只读面板、审核页后展开两趟到访与三条记录，经 HTTP 逐条读取并比对原附件字节。保存失败不开签退，签退定位失败保持记录和文件，可重试。证据见 `dom-http.json`。
- 前后端类型检查、Oxlint、Nest、Vite 完成，退出码均为 0。见 `build.json`、`vite.log`。Vite 保留配置、动态导入及包体积提示。

## 验证范围与交接事项

DOM 验证使用无头 Edge 的专用临时配置及回环 HTTP，通过页面脚本触发控件。未使用系统鼠标或向用户窗口发送输入。服务测试的数据库为隔离内存适配器，附件由本地 HTTP 接收，定位、地址解析、平台身份为测试边界。生产 PostgreSQL、对象存储权限、真实手机四点 GPS 与整单页面路由均未执行线上验收。PC 测试挂载实际轨迹共用的只读面板。03 补卡、04 协助人工时及其余票由对应负责人继续。本地总基线的开发状态尚未同步在线副本。合并时需核对并发版本。
交接时本地远端引用已并发前进至 `d241808`，相对开工基点多 17 次提交。与本专项修改重叠的已跟踪文件为 `server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts` 和 `scripts/check-task-actions.cjs`。上述验证基于 `862efb3` 加本地修改，合并负责人需逐段整合并复测。
