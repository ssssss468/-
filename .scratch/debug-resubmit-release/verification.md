# 调试任务提交后编辑与入口清理验证

## 变更

- 手机调试执行页允许在回单已提交且工单未结束时继续查看和编辑资料，并支持再次提交调试回单；终态与已取消记录保持只读。
- 已提交到访记录保持锁定；再次编辑阶段任务时，已提交到访数量只收敛到当前到访总数，不放大可改范围。
- 删除调试执行页独立的“查看调试客户评价”快捷按钮；客户评价信息仍保留在客户评价任务节点内。

## 验证

- 基线为 `origin/main` @ `6cb2c50`，仅叠加上述最小改动，未回退主线上的调试准备、历次执行记录展示删除及转派选项增量。
- `tests/debugging-submitted-edit.test.cjs`：2/2 通过，覆盖提交后编辑、再次回单和终态只读。
- `scripts/check-debugging-node-interactions.cjs` 通过，并断言快捷入口不存在。
- 双端 TypeScript、全仓 Oxlint、`git diff --check` 通过。
- Nest 生产构建 221 files 通过；Vite 生产构建 6464 modules 通过。
- 本地隔离测试未写生产数据、未发通知、未提交业务单。

## 已知边界

- `tests/debug-draft-preparation.test.cjs` 与 `tests/debug-visit-records.test.cjs` 中 8 个既有用例在 `origin/main` 原样基线同样失败，原因是测试夹具命中 `canEdit` 门禁；与本次改动无关，已留证不计入本轮通过。
- `tests/debugging-transfer.test.cjs` 需要 `dist` 构建产物，构建完成后可直接运行；本轮专项验证以调试执行相关隔离测试和脚本为准。
- 生产页面点击与真实手机端仍需发布后回查。
