# 02: 工单状态推导函数

**What to build:** 交付由节点状态推导工单整体状态的能力：给定任意一组合法的节点状态，能唯一得出工单对外展示的状态。各页面与通知不再各自拼状态字符串。

**Blocked by:** 01 节点状态类型与流转规则定义

**Status:** ready-for-agent

- [ ] 全部合法节点状态组合都有确定的工单状态输出
- [ ] 同一组输入多次推导结果一致，脚本可复跑核对
- [ ] 脚本覆盖施工、调试、验收三种活跃节点场景

## Comments

- 2026-12-15 已实现：shared/delivery-source/ticket-state-derivation.ts 纯函数推导（输入 status+currentNode，输出 state/label/node 三元组）；67 种组合与现状展示函数逐字对齐，唯一有意差异=验收节点 in_progress 显示「验收办理中」（现状为通用文案「进行中」）；历史遗留 pending_accept/accepted/appointed 在施工/调试有映射，在验收节点属脏数据有意落兜底保留现状文案；校验脚本 check-ticket-state-derivation.cjs PASS，提交 0de54a0。口径文档 §3 已更新。待主会话合并发布。
