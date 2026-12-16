# 02 关联与派单查看入口沿用工单服务地址

Status: ready-for-agent
Execution: released-production-readonly-verified-business-write-unverified

## What to build

项目关联、服务商查看工单及H5建单入口的工单详情使用保存的服务地址。完整地址不再被行政区前缀重复拼接，各入口保持相同文本。

## Blocked by

None (can start immediately).

## Acceptance criteria

- [ ] 项目关联接口和页面直接显示本单服务地址，没有再次拼省市区。
- [ ] 服务商确认/外部转派共用查看工单只显示服务地址。
- [ ] H5建单入口工单详情浮层采用服务地址标签与已存文本。
- [ ] 地址为空和历史短地址按既定原文/空态处理，不用项目档案地址代替。
- [ ] 显示地址的通知卡片沿用同一值，读取不会触发保存或推送。
- [ ] 页面及接口验证包含完整地址、直辖市、长地址、空值和权限拒绝。

## Execution evidence

2026-12-16已开发，服务读取/真实保存回归、实际React SSR与七项浏览器DOM通过，证据见verification.md及results。生产权限拒绝、多账号和业务保存未本轮实测。复合验收项仅部分覆盖时保持未勾选。
