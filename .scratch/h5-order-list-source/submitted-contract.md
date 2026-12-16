# 移动建单子任务接线

子任务采用主会话约定的GET mobile-work/context，预期响应至少包含canManage布尔值、staffId和staffName。H5初始化及刷新先读取该身份，再允许管理列表和创建入口。

现有tickets列表未包含serviceAddress，本子任务保持现有列表字段展示项目、合同、联系人、状态和创建时间，详细地址在每次回读的详情中展示，未增加逐条详情请求。若主会话需要列表直接显示地址，可在既有列表契约增加serviceAddress后补展示。

独立树为C:/Users/AZP-G0568/.codex/worktrees/ais-h5-submitted-impl/aiservice-src，所有应用改动仅限client/public/mobile-delivery-home.html。
