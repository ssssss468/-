# 03 服务地址跨页面联验与交付记录

Status: ready-for-agent
Execution: released-production-readonly-verified-business-write-unverified

## What to build

以同一工单验证创建、编辑、详情、项目关联、服务商查看及H5任务的地址一致性，确认网格和定位链路正常，形成可复核证据与交付记录。

## Blocked by

- 01 交付工单详情与编辑统一服务地址。
- 02 关联与派单查看入口沿用工单服务地址。

## Acceptance criteria

- [ ] 使用实际PC/H5组件和既有接口验证同一工单跨页面地址文本一致，无重复行政区。
- [ ] 创建和编辑保存、刷新重开及失败/冲突保留草稿通过，区域和坐标仍真实持久化。
- [ ] 网格匹配、地图选址和实际签到位置区分正确，不以模拟定位冒充生产。
- [ ] 完成适用工程检查，记录隔离边界、生产只读及真实写入各自结果。
- [ ] 更新总基线、交接文档、外部HTML及线上副本同步状态。
- [ ] 如执行正式发布，重新核对最新远端和生产完整增量，记录release状态、提交和错误日志。

## Execution evidence

2026-12-16已开发，服务读取/真实保存回归、实际React SSR与七项浏览器DOM通过，证据见verification.md及results。生产权限拒绝、多账号和业务保存未本轮实测。复合验收项仅部分覆盖时保持未勾选。
