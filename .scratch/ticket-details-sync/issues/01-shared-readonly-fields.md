# 01: 共同只读工单字段同源展示

**What to build:** PC查看详情与服务商确认查看工单共用一套基础/物料/服务信息，名称、分组、顺序、日期和空值统一，既有编辑及任务鉴权保留。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [x] 两入口共同字段使用同一组件，物料编码及链接正确。
- [x] 当前服务等级覆盖来源、null施工要求及历史空值正确。
- [x] 两端预期施工时间统一可读格式，PC编辑不受影响。
- [x] 实际页面比较、类型/lint/构建及既有回归通过。

## Dispatch
主会话实现并验收。

## Execution
2026-12-16 主会话完成实现、隔离DOM回归及生产058两入口只读复核；release7719792967364496386 finished @aacaef3。权限账号接力与编辑业务写入边界见verification.md。
