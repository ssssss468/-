# 07 手机建单保留用户选择的服务等级

**What to build:** 手机建单选择服务等级后，最终提交和重开显示用户选择的值，与PC建单及服务端保存一致。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent
Execution: implemented-verified

- [x] 合同初值为SLA-A而用户改选SLA-C时实际提交SLA-C。
- [x] 默认值、重选合同、用户修改及空值按现有必填规则处理。
- [x] 使用实际手机提交函数捕获请求，并验证服务端及详情回读。

## Comments

ORD-01，复现已确认。
