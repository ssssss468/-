# 04 软件授权列表筛选与实际选项一致

**What to build:** 授权列表可按申请类型、申请日期和全部已支持的业务状态准确筛选，创建、详情和筛选采用同义选项和实际请求值。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent
Execution: implemented-verified

- [x] 申请类型选项显示中文名称并提交真实ID。
- [x] 日期按明确年月日格式发送，服务端正确执行日期范围且不静默忽略非法日期。
- [x] 撤回状态可筛选，列表与详情文案一致。
- [x] 真实选择交互及相应服务过滤回归，空值与历史记录兼容。

## Comments

关联CATALOG-01至03，沿用原授权闭环父任务。
