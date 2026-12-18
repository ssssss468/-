# 后端独立核验

2026年12月16日子任务只新增协调路径测试及本报告，未修改业务代码、未提交、未发布、未使用生产写入。

新增测试文件为 tests/license-parkcode-approval-sync.test.cjs，使用真实LicenseApprovalService及真实LicenseParkCodeBackfillService，模拟仅限数据库及飞书API边界。

运行 node --test tests/license-parkcode-approval-sync.test.cjs，初轮10项中3项通过、7项失败。原始输出见approval-sync-initial.log。

## 初轮通过

- PENDING不写正式编码。
- PENDING到APPROVED自动回填，并保持待实际授权办理。
- APPROVED状态未变化但上轮failed时仍能补偿。

## 已由协调路径测试复现的问题

1. API读取过程中当前审批实例被替换，旧请求仍然调用Base正式写入，随后才在persist拒绝。测试记录到recMain被写入PARK-APPROVED，属于先污染正式数据再发现旧实例。
2. 已完成applyStatus3、已撤回或关闭applyStatus6被迟到REJECTED响应改为5，终态被回退。
3. missing、conflict、blocked缺少显式重试路径。现有retry-parkcode控制器只调用syncInstance，而syncInstance对状态未变的APPROVED仅按requiresAutomaticWork决定，三种状态永远不会处理。测试使用拟议forceBackfill选项作为协调契约，根代理需实现明确强制重试语义或独立retry方法并同步此测试调用。
4. syncPending没有排序或游标，前batch个持续失败记录会永久饿死后面的待处理申请。测试batch2、三条记录连续执行两轮，最后一条没有被处理。

## 源码审查另发现的风险

- 仅检查空串及“无”等占位，没有拒绝明确中文项目名错填为编码，历史实例中已有此真实样本。
- 延期rowMismatch传给所有目标，包括主目标，会连带拒绝本应可独立处理的主子系统。
- extensions中的无效正式引用被flatMap静默丢弃，缺行或错行未必登记对应目标错误。
- 主目标成功但延期项失败或冲突时，只在整个state.completed才更新授权申请parkCode，导致已成功主编码仍显示原空值。
- BaseRepository新增正式写入绕过现有writesEnabled/demo门槛，也没有独立自动回填门槛。
- 外部Base按先读后PUT修改，没有条件更新或有效目标并发保护，读后到写前若正式值改变会覆盖其他写入，需与主会话裁定的真实API并发能力一致。
- processApproved未先验证当前数据库实例及批准状态。需要在任何外部写入前重读及保护，而非只依赖persist末尾校验。

本报告是源码和隔离真实服务证据，不构成生产审批自动写入通过。

## 修复后第二轮

根代理修复后，原10项协调测试全部通过，输出见approval-sync-fixed.log。

新增第11项覆盖“PENDING状态始终未变化”的队列公平性，当前仍然失败。syncPending虽按updatedAt、id排序，但未变化PENDING响应不写updatedAt，前batch条长期审批中的申请每轮都被优先选中，后续申请永远无法同步。本轮使用3条PENDING、batch2、执行两轮，飞书实例读取始终只有2个不同ID，预期应覆盖3个。输出见approval-sync-second-review.log。

建议每条扫描尝试完成后都轮转扫描游标或独立尝试时间，而不是只在异常或编码回填落盘时更新。根代理决定采用updatedAt轮转时，成功但未变化的审批也需要更新时间；条件写入应避免并发实例变化后误改数据。

已复审确认旧实例前置校验、终态保护、forceBackfill重试、主项与延期错误隔离、主项独立更新、正式项目及名称校验、中文错填拒绝已在当前代码中出现。Base受控写入已有独立暂停开关。外部Base仍为读后PUT，应用内同目标事务锁只能串行本应用回填，不能对人工或其他应用提供外部原子条件更新保证，需在最终验收边界中准确说明。

## 最终复验

根代理在每轮扫描的finally中记录尝试时间后，再运行同一11项协调测试全部通过，零失败。PENDING未变化队列也已覆盖后续实例。最终原始输出为approval-sync-final.log。源码复审确认扫描时间记录失败有独立捕获，不阻断其他申请。

本子任务没有发现需要继续扩大测试范围的新问题。生产实际应用身份写入、跨端页面及外部Base人工并发边界仍由主会话按真实证据登记。
