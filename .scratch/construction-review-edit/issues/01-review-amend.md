# 01: 审核更正与历史及流程一致性

**What to build:** 原审核群成员可以修改已审核施工结论，保留历史并安全衔接退回与后续流程。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] 首审、再次修改、同结论说明、同请求重试分别正确。
- [ ] 权限/CAS/下游及整改快照保护有效。
- [ ] 首次退回和改退回通知正确，不重复推进。
- [ ] 旧施工动作回归与新增实际服务方法测试全部通过。

Execution: review_backend开发。原首次退回fixture/guard兼容失败已登记并修复后重测。
