# 施工审核结果编辑独立审查

2026-12-16。仅只读审查产品代码、运行既有隔离回归；未修改产品、未提交、未发布、未生产写入。

## 当前验证

实际运行 `node scripts/check-construction-review-edit.cjs`：13项通过。已确认审核群权限、版本CAS、前后reviewHistory、通过改拒绝恢复施工handler、只更正说明不推进/不增加新通知、后续执行/关联/验收/客户确认锁定、整改草稿变化拒绝改通过、历史缺快照说明更正、自动完成后无进展撤回等。

## 需修复的边界

### R1：reviewInfo多次读取可能拼成不同版本的权限和状态（建议发布前修复）

reviewInfo先读取row，再调用get(id)另读一次row；revision返回execution.revision，但reviewCapability使用首次row的currentNode/status/fields，并未确认两者版本相同。review()虽然随后又读取当前row并比较body.revision，但没有重算能力：若第一次row为可审核状态，第二次get已是新revision（例如并发关闭/取消或下游办理），调用者传入新revision时，可能拿旧row权限配新state执行。CAS只能防止version再变化，不能识别已经拼错的读取。

最小修复：reviewInfo在获得execution后要求 `(row.deliveryRevision ?? 0) === execution.revision`，不一致返回409或重读；或让get/document构建复用同一个row。review最终读取再核对同revision则可保持现有CAS。建议增加实际方法测试：两次support.getTicketOrThrow返回N/N+1，后者cancelled或closed；必须409且无persist/历史/通知。

已用现有真实方法fixture做隔离复现（内存编译原脚本并导出fixture，未修改脚本）：首次row为revision3的待施工审核，get返回revision4且当前row已cancelled；以revision4调用review通过后，实际持久结果为debugging/pending_subsystem/revision5，cancelledRevived=true。不是仅理论风险，发布前需阻止混合快照。

### R2：验收sysParam只做JSON语法校验，语义损坏会被当成无进展（建议发布前修复）

当前真实AcceptanceExecutionService.Job为顶层state= pending/complete、note字符串、可选submittedAt/submittedFiles；文件暂存写工单deliveryFields.acceptanceFiles，正式提交另写job submittedFiles。当前检查已正确识别正常state complete、note、submittedAt，并且按正确key delivery-acceptance-task读取；不存在把任务当作嵌套state.data的问题。

但JSON.parse('{}')、'[]'、'{"state":"unknown"}'、'{"state":"pending","note":null}'等不会被catch，并可落到canChangeResult=true。说明文案声称“验收任务记录无法核验则不能变更结论”，这些语义损坏同样应fail closed。建议使用轻量schema校验对象形状、state枚举、note类型及可选submittedAt/submittedFiles；解析失败仅允许同结论说明更正。submittedFiles非空也应视为已办理，即便state/时间字段不一致，不能靠不完整行撤回实际验收。

建议补测真实结构的complete、pending+已保存files、pending+note、语义损坏对象/数组/未知state及语法损坏；相反结论零写入，同结论说明仍可更正。

已复现JSON对象`{}`：真实reviewInfo.canChangeResult=true，随后相反结论写入成功，工单退回in_progress。应改为仅同结论说明可保存。

## 建议完善的展示与测试口径

- ReviewForm变更历史目前展示时间、结论变化和next.reason，但未展示operator、submittedAt及previous.reason。数据已在reviewHistory完整保存，尚不构成审计数据丢失；建议页面补“办理人/提交批次/修改前后说明”以便用户分辨是谁修改哪一批。
- 既有测试名“same request is idempotent”实际每次使用最新revision；它验证重复当前结果不追加历史，并未重放相同HTTP payload。真正旧revision重试会409，不会产生新历史或新通知，可接受但应补测/说明，避免宣称同payload必定200。
- UI QA fixture手写响应状态机，验证了当前React表单点击、回显、失败保留等；不代表这些DOM调用经过真实ConstructionExecutionService。服务13项与DOM证据应分别写明。

## 已确认的安全行为

- 后续DebuggingExecutionService每次实际命令/工时/补卡都有deliveryNode=debugging的执行记录并在事务内增revision；子系统实际变更日志action正是subsystem_association。现有锁定查询与实际存储相符。
- 正式验收文件保存在工单acceptanceFiles，提交有acceptAt；当前检查会锁定相反结论。job顶层state/说明检查口径正确，R2是语义损坏补强。
- state.customerReceivedAt存在时只能更正说明，未见本次新增路径清除客户确认或复活已确认状态。固定customerToken本轮沿用旧规则，退回后状态非pending_customer_acceptance时客户确认接口不能推进；重批同一未修改提交后旧固定二维码再次ready属于既定固定码规则，不能改成轮换token。
- 审核权限仍由ConstructionReviewNotificationsService.requireReviewer实际审核群成员确认，未由管理员角色直接放开；前端禁用不代替后端权限。
