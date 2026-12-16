# 01 交付工单详情与编辑统一服务地址

Status: ready-for-agent
Execution: released-production-readonly-verified-business-write-unverified

## What to build

PC交付详情及列表/详情编辑围绕一个服务地址展示和保存。显示创建时保存或经授权修改的原文，普通服务信息不再排列省市区、详细地址和坐标。H5本人任务与整单同值。

## Blocked by

None (can start immediately).

## Acceptance criteria

- [ ] PC详情和两种编辑入口统一服务地址，保存刷新回显同一文本。
- [ ] 创建和编辑仍保留既有区域与坐标载荷、地图识别、网格匹配、权限和版本处理。
- [ ] H5任务摘要与整单读取同单地址，交付可达的旧信息卡无重复区域行。
- [ ] 空地址显示空态，长地址换行，旧单短地址原样显示，不猜补。
- [ ] 新地址修改日志采用服务地址名称，历史记录保留。
- [ ] 实际页面与保存接口覆盖成功、失败、409、只读和未授权。

## Execution evidence

2026-12-16已开发，服务读取/真实保存回归、实际React SSR与七项浏览器DOM通过，证据见verification.md及results。生产权限拒绝、多账号和业务保存未本轮实测。复合验收项仅部分覆盖时保持未勾选。
