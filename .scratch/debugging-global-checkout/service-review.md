# 调试全局暂存签退：独立服务回归核查

核查更新时间：2026-12-16 11:05（Asia/Shanghai）。核查工作树：`C:/Users/AZP-G0568/.codex/worktrees/ais-debug-global-checkout/aiservice-src`，HEAD `c53148a3a025f197218cf2ccdc8d07fe90895bd3`，已合入并发 `761423b`。

结论：现有服务支持“先 save，成功后再显式 temporary”的两阶段流程，**第二阶段必须传 save 返回的新 revision、完整 draft 和签退照片**。不支持仅携带 action/revision/file 的“无 draft 签退”。本次未发现需要修改服务业务代码的阻断问题；两阶段的草稿传递和失败回读由主会话 UI 正确接入后，仍需完成页面验收，不能凭本报告宣称完整功能已验收。

再次到访按用户最新规则：签退后直接重新定位签到，**无需出发或签到照片**；签退照片仍是 temporary 的必填项。新脚本已删除旧“先出发”失败断言，实际验证不带 file、不调用 depart 的 sign 成功，新增 visit 的 departedAt/signFile 均为 null，原到访及历史照片、完整草稿（含附件）和有效 done 保留，重新 get 后仍一致。开局读取的 spec.md 中“重新出发→拍照定位签到”为旧口径；主会话正在并发更新规格与验收，本轮按用户指定范围仅更新本报告及独立脚本。

## 范围与约束

- 已读工作区及仓库 `AGENTS.md`、总基线 §4.3.1.2、本目录 `spec.md`、服务、共享 schema 和 controller。
- 本轮仅修改本报告与独立脚本 `service-review-regression.cjs`，未编辑任何旧脚本、服务、schema、UI 或其他文档；无提交、发布、浏览器启动或系统输入操作。共享树中主会话的预览桩、DOM 验收脚本及辅助脚本改动均未触碰。
- 为保持共享树稳定，本次不 fetch、不切分支、不创建 worktree、不查生产 release；本报告仅对上述本地服务版本负责。
- 测试执行实际服务和共享校验，数据库、人员身份与地址解析使用隔离边界；无生产数据写入、外部 API、真实上传或消息推送。这些隔离结果不代表真实角色和生产全流程通过。

## 回归命令与实际输出

均在工作树根目录执行。独立回归及既有服务回归退出码为 0；AMap 既有脚本退出码为 1，原因见下文：

```text
node scripts/check-debugging-inspection-service.cjs
PASS: 73 real debugging service assertions with isolated persistence, construction evidence, permissions, lifecycle and review readback

node scripts/check-amap-checkin.cjs
AssertionError [ERR_ASSERTION]: 签到落库前必须先解析地址：无效坐标先拒绝、不落库
    at scripts/check-amap-checkin.cjs:31:9

node .scratch/debugging-global-checkout/service-review-regression.cjs
PASS: save -> explicit temporary -> blocked writes -> direct location-only revisit/sign -> receipt/return; draft/files/done/history preserved
PASS: incomplete draft, selective done invalidation, assistant/other/node/remote boundaries
PASS: persistence CAS loser refuses snapshot/log writes (injected zero updated rows)
PASS: validation/save failure unchanged; committed checkout survives response-read failure and retry creates no duplicate
CONFIRMED CONTRACT RISK: temporary requires full draft and accepts empty draft as replacement
PASS: 105 independent service assertions; real service + schemas, isolated persistence/address boundary; no live acceptance
```

共明确计数 178 项服务断言通过。AMap 脚本第 30 行仍用 `signFile:cmd.file});` 字符串定位签到写入末尾，而新服务采用 `signFile:cmd.file??null});`，导致 pushEnd=-1，第 31 行静态接线断言失败。实际服务仍先 await resolveCheckinAddress，再 push visit；这是旧源码字面匹配未适配可选照片，不能据此判为地址解析顺序回退，也不能把该脚本记为通过。按用户范围未修改该旧脚本，交由主会话跟进。

新脚本从旧服务脚本内存加载 fixture 前缀，未修改旧脚本，也未执行其测试主体；地址解析仅在新脚本的内存加载器中替换。fixture 将 Nest 异常统一为 BusinessError，因此动态断言覆盖错误文案和状态不变；400/403/409 的类别依据实际源码中的异常类型核实，未启动 HTTP 服务验证响应码。

## 要求逐项结果

行号均相对于仓库根目录。服务简称 `server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts`；schema 简称 `shared/delivery-source/debugging-execution.ts`。

| 核查项 | 实测结果 | 源码证据 |
|---|---|---|
| save 保留进行中 visit | 通过。revision 0→1，原 visit 整体不变，outAt 仍为 null，departedAt 保留；相同 draft 不影响 done；生成 procedure 快照，不签退。取消后只需停止后续调用，重新 get 仍为进行中。 | 服务 119–133：save 走资料校验与 persist，不执行 temporary 分支。 |
| 未填完整也能保存及签退 | 通过。只有 equipmentConsistent 的不完整草稿可 save，再 temporary；无强制 task 完整性校验。 | 服务 131 的阶段校验仅限 task，receipt 另有全项校验。 |
| temporary 结束当前 visit、清 departedAt | 通过。当前 visit 写 outAt/outFile，departedAt=null，visit 数量仍为 1；生成 checkout 快照。保持 debugging/pending_debugging，不产生 receiptAt 或 returnPunch。 | 服务 47、130、133。 |
| 签退后 save/task/receipt 拒绝 | 通过。最新 revision 下三类命令均因末次 visit 已 outAt 被拒绝，无 revision、快照、日志或持久化状态变化。重复 temporary 同样拒绝。 | 服务 108–109 的 receipt 门禁、119 的草稿/任务/签退门禁。 |
| 直接重新定位签到保留 draft/files/done | 通过。签退后不发 depart、不传 file，使用新坐标 sign 新增第 2 条进行中 visit，departedAt/signFile 均为 null，坐标及隔离解析地址写入；原 visit（含历史照片）、完整 draft/附件及有效 done 保留，get 回读一致。旧 revision 签到及成功后的旧 revision 重放均冲突，最新 revision 重复签到被拒绝，失败无持久化变化。 | 服务 101–106；独立脚本 revisitRevision 与 reopened 断言。 |
| done 有效性 | 通过。相同 draft 的 save/temporary 保留 inspection/devices/training；核查结果变化时仅移除 inspection，devices/training 保留，并跨签退保留。 | 服务 129 调用 debugTaskData 比较新旧资料。 |
| 后续回单、回程独立 | 通过。再次签到后可 save、receipt，进入 pending_customer_acceptance；回单后 save/temporary 被只读保护拒绝；return 独立成功且拒绝重复。 | 服务 59–66、76、108–117。客户扫码和审核沿用既有 73 项服务回归，本专项未再模拟完整生产链。 |
| 权限、节点和远程边界 | 通过。其他人员、协助人员不能 temporary；施工节点不可办理；远程可 save、不可 temporary。 | 服务 29–33、68、75、130。 |
| 校验/保存/签退失败保护 | 通过。未知字段、无效 task、跨工单照片路径、注入的 save/temporary 事务入口失败均不改变持久化状态。第一次 save 已成功但签退失败时，其草稿和进行中 visit 保留。 | 服务 120–131 在 persist 前校验，state 从 schema 解析出的独立状态构建。 |
| revision、重复请求、CAS | 通过。旧 revision 的签退被前置 ConflictException 拒绝；同 revision 成功后重放冲突；最新 revision 重复签退被业务门禁拒绝。注入 update returning=[] 时真实 persist 抛冲突且未执行任何 insert。 | 服务 58 前置校验；45–46 数据库条件更新；47 起才写快照、日志。 |
| 已落库但响应失败 | 已复现并确认恢复路径。temporary 在 persist 后 get 失败时，调用会报错，但 visit 已签退，revision 已加一且只有一份快照。get 回读可辨识；旧版本重试冲突，刷新后重复请求被门禁拒绝，不重复落快照。 | 服务 133：先 await persist，再 return get。 |

## save → 单独 temporary 的接口契约

controller `server/modules/delivery/legacy/modules/ticket/debugging-execution.controller.ts:17` 将同一 POST 命令入口直接转交 service.command；没有独立的无 draft 签退端点。schema 55–56 严格定义两类请求：

```ts
// 首次请求
{ action: 'save', revision: r, draft: fullDraft }
// 保存响应为 DebuggingDocument，revision = r + 1，state.draft 为已规范化草稿。
// 用户在弹窗明确确认后，才发送第二次请求：
{
  action: 'temporary',
  revision: savedDocument.revision,
  draft: savedDocument.state.draft,
  file: uploadedCheckoutPhoto
}
```

实测第一步 r=0 保存成功，第二步传 0 被拒绝，改用 1 且完整携带 draft/file 才成功变为 2。无 draft 的第二步被 schema 拒绝为“调试资料格式不正确”。两个请求各自提交事务，中间允许取消；第一步不触发签退。第二步不需要设备调试、培训等全部完成。

## 风险与主会话接入检查

1. **需要落实：temporary 仍会覆盖整份草稿。** 它与 save/task 共用 `state.draft=cmd.draft`（服务 129），不是“读取已保存草稿后只写签退”。新脚本实测：save 后用最新 revision 传 `{values:{},files:{}}` 的 temporary 会成功，原资料被清空且 done 全部失效；传 `draft:{}` 也会被 schema 默认值解析为空草稿。因此弹窗确认应使用最近一次成功 save 返回的完整 state.draft；不要组空对象，不要仅提交当前 tab 字段，不要在 revision 刷新后沿用另一份旧草稿。该行为为现有通用草稿替换契约，未在本次修改服务。
2. **需要落实：两阶段间有并发窗口。** save 返回后的 revision 必须用于 temporary。若弹窗期间预约、任务、关联或其他会话更新 revision，temporary 应显示冲突并回读核对；不能盲目把新 revision 搭配旧 draft 强行覆盖。前置 revision 和持久层 CAS 已核实；完整 PostgreSQL 并发双请求未跑。
3. **需要落实：失败需区分“未落库”和“响应失败”。** 已实测 persist 后 get 出错仍然完成签退；页面不能据 Promise reject 推断仍签到。超时/响应失败应 get 回读 outAt/revision；确认已签退后同步页面状态，未签退才保留弹窗重试。save 也具有相同的 persist→get 调用形态。
4. **需要落实：get.canEdit 不是签退后的写入许可。** 服务 get 主要依据本人和节点计算 canEdit，签退后仍可能为 true；UI 需同时检查最新 visit 的 outAt、receiptAt、现场模式等状态，写接口已有额外门禁。本报告动态验证签退后 canEdit 对应的写接口仍拒绝，未验 UI 锁定效果。
5. **既有边界：附件只校验路径前缀。** `file()`（服务 135）验证属于当前工单，未在此服务验证对象真实存在或 MIME 是照片。新脚本的文件与地址均为隔离 fixture，用于服务状态校验，不能作为真实照片上传/定位验收证据。
6. **测试局限：** 隔离 fixture 的事务不实现真实数据库回滚；已注入事务入口失败、CAS 零行、提交后回读失败，但未注入“update 成功后 snapshot/log insert 失败”的真实 SQL 回滚，也未执行生产 HTTP、真角色、上传、页面点击、手机重开。实际源码将 update/快照/log 放在同一事务；真实数据库原子性仍依赖数据库实现。新脚本依赖旧 fixture 的源码前缀，旧 fixture 重构时需同步调整独立脚本。

## 版本证据

本轮读取的本地文件 SHA-256 如下；对应服务、schema、旧服务脚本无工作区 diff，本轮未修改：

```text
server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts
755D45241BD8227326945F8EF11AB1F094FE2AA8160D86A61DC94DDF2814B33A

shared/delivery-source/debugging-execution.ts
1C74BBFD7EFD7FAF87DDDEED5149E8969B976C806AFC342B512B097BF6A75408

scripts/check-debugging-inspection-service.cjs（核查结束时）
C1BE9FA1AFC6B4A24025A48C4506E005738C415AF8D2DB84BF7E5DBA9BCD46F2
```

独立服务核查完成；主会话仍须验证完整草稿与新 revision 传递、弹窗取消不签退、提交后失败回读、签退立即锁住资料及引导再次签到等页面行为。
