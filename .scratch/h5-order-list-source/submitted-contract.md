# 移动建单子任务接线

子任务采用主会话约定的GET mobile-work/context，预期响应至少包含canManage布尔值、staffId和staffName。H5初始化及刷新先读取该身份，再允许管理列表和创建入口。

初次子任务交付时tickets列表未包含serviceAddress，因此当时只展示项目、合同、联系人、状态和创建时间。主会话最终复核已补齐同源列表serviceAddress，并恢复卡片服务地址。该字段从现有批量工单查询映射，不增加逐条详情请求。13项产品HTML DOM及生产卡片地址与接口同值验证通过，最终发布见publication.json。

独立树为C:/Users/AZP-G0568/.codex/worktrees/ais-h5-submitted-impl/aiservice-src，所有应用改动仅限client/public/mobile-delivery-home.html。
