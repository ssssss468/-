# 01: 调试任务提前可见时说明办理条件

**What to build:** 调试人员在施工阶段仍可查看已指派的任务，并在任务列表和执行页明确看到“待施工完成后办理”及当前只读原因。工单进入调试节点后，原入口刷新即显示真实调试状态和可办理操作。协助人员继续明确只读。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

**Execution:** completed, isolated-browser-passed, production-readonly-confirmed

- [ ] 施工阶段的调试任务进度不误报为可办理的待关联状态，执行页不引导用户在此时关联或签到。
- [ ] 进入调试节点后页面及列表刷新回读实际状态，指定调试人员可办理，协助人员仍只读。
- [ ] 服务端继续拒绝施工阶段的调试命令，页面提示与拒绝原因一致。
- [ ] 手机端从任务卡点击进入并回退的真实交互通过，刷新后结果一致。
