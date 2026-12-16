# 15 历史档案入口保护正式服务商和人员镜像

**What to build:** 历史列表中的正式Base镜像跳转正式档案维护，旧写接口禁止直接改镜像，避免多入口短暂分叉和同步覆盖。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent
Execution: implemented-verified

- [x] 服务商及人员两个旧页面的镜像行显示正式档案链接。
- [x] 四个旧修改与启停接口拒绝镜像并提示正式入口。
- [x] 来源在检查后变为镜像时，更新条件继续阻断写入。
- [x] 普通历史档案仍按原业务权限维护，缺失记录返回404。
- [x] 八项真实服务及两项实际列表组件回归通过。
