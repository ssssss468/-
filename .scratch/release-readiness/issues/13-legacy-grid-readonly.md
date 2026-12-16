# 13 旧档案网格入口遵守CRM统一维护规则

**What to build:** 旧档案服务网格页使用正式网格目录，历史网格写接口拒绝手工修改，避免覆盖同步镜像或新增不受CRM维护的网格。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent
Execution: implemented-verified

- [x] 确认旧档案页面存在新增、编辑和状态变更入口，接口直接写SQL镜像。
- [x] 旧页面使用正式只读网格目录。
- [x] 三个历史写入口在服务端拒绝修改，且拒绝前无数据库写入。
- [x] 保留旧读取契约及内部同步，不依赖尚未上线的国家五级能力。
