# 调试要求合并派单

2026-12-16。用户授权派单完成开发并测试。按工作区常规验收免逐次确认规则直接执行。

| 票 | 负责人 | 依赖 | 执行 |
|---|---|---|---|
| 01 来源与执行 | source-execution子会话 | 无 | 开发与服务/页面回归通过 |
| 02 页面联动 | pages子会话 | 无 | 开发与服务/页面回归通过 |
| 03 集成验收 | 主会话 | 01、02 | 集成复验及生产发布通过，完整生产闭环未实测 |

主会话基于495185a建立独立集成树ais-debug-required。子会话各用独立worktree，不提交、不推送、不发布，完成后给主会话可应用的diff及验证记录。主会话独立审查和统一发布。

共享契约约定采用debug-mode模块，normalizeDebugMode(value)将onsite/remote均归一为onsite，none保持none，非法值返回null。debugModeLabel(value)返回需调试/无需调试/空串。canonicalDebugModeSchema支持旧remote输入并输出onsite，公开表单选项仅onsite/none。
