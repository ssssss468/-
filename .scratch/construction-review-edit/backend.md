# 施工审核结果更正后端实现

2026-12-16。只改施工审核后端、共享状态及对应回归；未改前端、未写生产、未发卡、未提交或发布。

## 稳定契约

reviewInfo返回canReview、canChangeResult、reviewMode（initial/amend/unavailable）、reviewBlockReason；当前结果仍是execution.state.review。

execution.state.reviewHistory默认空数组，条目为submittedAt、changedAt、operator、previous、next。previous/next均为原review的result/reason/reviewer/at形状，previous允许null。旧记录更正时把现有旧review放入previous，保留来源证据；最新submission.review显示更正后的最新结果。

## 实际行为

- 首次待审核正常审核；已通过、已拒绝再次进入保持审核编辑能力。
- 同结果同原因是幂等读取，不增加revision，不重复nextNode、验收排队/通知或退回通知。
- 同结论更正原因只保存新审核历史与日志，不改变当前节点、handler、客户凭据或验收数据。
- 已通过但后续未实际办理，可更正为不通过：施工/当前handler恢复真实constructionStaffId、status=in_progress、submittedAt/completedAt清空，保留资料、客户固定token和原提交快照，closedAt清空。
- persist已补齐“旧review为approved且本次改为rejected”事务内入队退回通知，适用于row已到debugging的064，不再只认pending_internal_acceptance。重复保存和同结论说明修改不入队。
- 已拒绝改通过使用原submission.submittedAt；草稿与原提交快照有差异或缺快照时拒绝更改结论，不将整改中草稿冒充已提交版本。说明可更正。
- 直接自动完成、无后续办理分支可撤回到施工；真正客户确认或人工验收完成不可逆转，只可同结论补充说明。关闭/取消工单不开放修改。

## 下游防护依据

使用当前真实schema：ticketExecRecord中debugging/acceptance记录；ticketLog的subsystem_association、delivery_acceptance_save、delivery_acceptance_submit；正式deliveryFields.acceptanceFiles及ticket.acceptAt；delivery-acceptance-task参数中的complete、submittedAt、note；施工customerReceivedAt。没有使用不存在的debugging_execution列。

保持原审核群成员校验及整单revision CAS。所有结论变更均先检查最新revision，数据库CAS再次保护。没有按管理员身份绕过审核群。

## 验证

scripts/check-construction-review-edit.cjs执行真实ConstructionExecutionService.review/reviewInfo/persist和共享schema，隔离语义数据库与身份、通知、外部字段接缝，13组行为通过：初审/幂等、通过→拒绝→通过、同结论不重复流转/通知、五类下游办理保护、整改草稿保护、旧数据、自动完成及权限/CAS/必填。不是手写review业务模拟。

旧check-task-actions夹具补齐真实施工人员及下游只读查询接缝，最后重复通过从旧“必须失败”改为新“版本不增加”验收；不放宽产品身份判断。node scripts/check-task-actions.cjs完整通过；服务端类型检查、四文件定向Oxlint及git diff --check全部通过。

## 独立审查R1/R2修复

R1：reviewInfo对首次row与实际get构建execution的revision作一致性校验，不一致抛409；review最终再读row除revision外还比对currentNode/status，拒绝混合生命周期快照。专项夹具已改为真实get（不再覆盖get返回值），用实际support读次序模拟N/N+1取消/关闭，并确认零persist/历史/通知。另测最终再读即使旧写入器未增revision而改变状态也拒绝。

R2：验收任务使用真实Job轻量schema校验requirement、人员元数据、state、card、attempts、note以及可选submittedAt/submittedFiles；对象、数组、null、未知state、错误字段类型和语法错误均只允许同结论说明更正。submittedFiles非空即实际办理，即便state仍pending且没有submittedAt也锁定相反结论。真实完整pending、空说明和空submittedFiles仍可改结论。

新增精确HTTP请求体重放回归：相同旧revision payload提交成功后再重放两次均409，工单、历史、日志、版本和通知副作用完全不变。“当前最新revision下重复同结果”仍200幂等；两者不混称。专项总计30组通过，保留原13组。
