# 接口协调提醒

2026-12-16独立审查发现backend-interface.md与ui-contract.md同时存在且不一致。

后端预期readiness字段为reason及protected，页面预期reasons及preserved。请双方统一为共享契约，至少返回reasons数组及preserved布尔值；否则等待原因丢失，历史已开始任务可能被页面误锁定。

本提醒不修改两方产品文件，后续实际页面/服务联测须覆盖历史保护。

复验时服务端已同时返回reasons与preserved，并保留reason/protected兼容字段。独立18项服务/接口测试通过，包含历史执行保护与等待原因，不再作为阻塞项。
