# 任务执行与依赖

Status: ready-for-agent
Execution: specification-published; tickets-01-04-implemented; ticket-06-isolated-accepted; ticket-05-needs-info; production-not-verified

1. 01每次暂存完成情况和历史：无阻塞，优先。
2. 02每趟四点：无阻塞，与01协商到访标识后可并行。
3. 03补卡：依赖02。
4. 04协助人工时：依赖02，与03可并行。
5. 05客户评价/模板：无开发依赖，但业务边界needs-info，复用原13票，不挡01—04。
6. 06全入口联验：依赖01—05，可先验01—04，05未决整体不关。

用户已授权常规拆票、派单与验收粒度自主处理，不重复询问审批。本次完成的是正式任务落盘，未启动开发子代理、未实现/提交/发布新增业务代码。后续接单从01/02执行，不把ready-for-agent视为已开发。

## 协作约束

- 共用执行面板和调试服务分别设单一写入负责人；其他票通过独立worktree交付增量，不整文件覆盖。
- 与pc-execution-h5-alignment及服务商字段转派专项协调当前组件所有权，集成前重新核查远端与release。
- 只用终端/API/不干扰系统输入的DOM验证；禁止鼠标、焦点或向用户窗口输入。
- 工作树为C:/Users/AZP-G0568/.codex/worktrees/ais-debug-record-spec/aiservice-src；桌面attach_worktree返回“Choose a registered linked Git worktree”，未成功附加，按路径访问即可。
