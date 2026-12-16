# 04 软件系统模板开发状态

独立树 `C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-create-templates/aiservice-src`。代码已实现并完成本地验证。尚未提交、发布或生产写入。

接口已稳定。

- DeliverySubsystem新增可选`number`、`softwareSystem`、`solutionTags`、`legacyPhotoCategories`。name保留旧名称语义，number读正式`子系统编号`，softwareSystem读正式`软件系统`或根据明确软件类型过渡。
- 新分类helper位于shared/delivery-source/software-system.ts，独立于core代理负责的shared/subsystem-management.ts，父集成可核对字典一致性。
- DebuggingDocument新增可选templateChanges，列旧新模板类别。DebuggingState新增可选deviceTemplates，保存每个子系统的明确类别快照。
- 旧已提交记录没有新快照时，GET只读投影使用原solutionTags对应legacyPhotoCategories渲染旧模板，新快照存在则使用提交快照。GET不改存储，也不重写回单。
- 在办记录新旧分类不同会显示警告，投影移除陈旧devices完成标记，回单拒绝直到重新提交设备调试。当前必填和旧附件都保留。
- 新模板不再显示的旧附件以只读列表显示，服务端不允许保存时丢弃或篡改旧附件。
- 新流程从首次正常写操作记录模板基线，此后改解决方案不触发模板变更；设备调试确认及回单也写快照。

新增10项专项加关联/到访/审批回归共72项全部通过。双端TypeScript、变更文件Oxlint、git diff --check均通过，Nest197文件通过。任务操作旧模拟缺subsystems触发的问题已用快照捕获默认空列表修复，任务动作和调试节点脚本已全部通过。

## 文件清单

新增shared/delivery-source/software-system.ts、debug-template-state.ts，tests/software-system-debug-template.test.cjs。

修改shared/delivery-source/delivery-fields.ts、subsystem-association.ts、debugging-execution.ts、task-submit-validation.ts；server/modules/delivery/legacy/modules/ticket/delivery-subsystem-reader.service.ts、debugging-execution.service.ts；client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel.tsx；tests/subsystem-association-backend.test.cjs。

集成注意两点。父会话预定的number/softwareSystem字段已按要求添加，不使用subsystemNo。DebuggingExecutionPanel只添加顶部模板差异提示和原模板附件只读列表，父会话编号展示应在自己的改动上叠加本块。

## 验证命令

`node --test tests/software-system-debug-template.test.cjs tests/subsystem-association-backend.test.cjs tests/subsystem-association-consumer.test.cjs tests/debug-visit-records.test.cjs tests/debug-approval-readiness.test.cjs tests/debug-approval-readiness-integration.test.cjs`

`node scripts/check-task-actions.cjs` 和 `node scripts/check-debugging-node-interactions.cjs`。

当前没有实际浏览器DOM、生产真实角色或生产写入证据，由主会话票06联验完成。快照仅保存分类，不复制影像模板内容，本次不改变已有拍摄内容和数量。

## 独立审查P2修复

父会话复现已提交旧模板恢复后残留新分类的“缺少明确的影像执行分类”。已在代理树修复，主树需要增量同步两份文件。

- shared/delivery-source/debug-template-state.ts
- tests/software-system-debug-template.test.cjs（新增末尾两项回归，主树若有新测试只追加这两项）

修复方法为先用原当前分类、空missingFields计算当前分类自身错误，移除这些对应错误；恢复历史类别后再计算该历史模板的真实错误。项目归属、档案读取等独立诊断原样保留，不再按文本前缀宽泛删除。

新增测试从真实DeliverySubsystemReader读取“软件类型=其他、旧方案=出入口”的记录，复现当前分类缺项，再通过真实调试服务审核GET证明旧出入口要求恢复、影像校验无新错误、存储快照不写。另覆盖项目归属和档案读取错误保留，以及历史空分类、未知类别仍产生正确历史错误。

本轮四组专项/关联/消费者/到访共41项通过，Nest197文件、服务端TypeScript、变更两文件Oxlint及git diff --check通过。未提交、发布或生产写入。
