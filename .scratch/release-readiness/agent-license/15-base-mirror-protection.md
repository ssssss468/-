# 15 旧服务商与人员Base镜像保护

Status: done
Execution: implemented-and-isolated-verified
Priority: P1

2026-12-16 按主会话增派实施。独立树为 ais-readiness-license/aiservice-src，未提交、推送或发布，未修改生产业务数据。

## 行为与范围

旧档案的 updateProvider、updateProviderStatus、updateStaff、updateStaffStatus 均先读取记录，BASE- 镜像返回403并提示到正式档案维护，不存在返回404。更新SQL再次使用 NOT LIKE BASE-% 条件，检查后来源变为镜像时也不会写入。更新未成功则重新读取，以正确返回镜像受限、已删除或并发变更。

普通历史本地档案原有字段更新及启停仍可办理，原路由角色授权保持现状。新建历史档案行为沿用原业务。

ProvidersSection 和 StaffsSection 对镜像行显示“正式档案”链接，对本地行保留编辑及启停。链接直接使用 providerNo/staffNo 的 BASE- 后缀，并进行路径编码，分别前往 /directory/providers/:recordId 和 /directory/staff/:recordId。链接使用现有正式路由及权限。

## 先红后绿证据

新增 `tests/archive-base-mirror-write.test.cjs`，原代码八项均失败，四个接口对镜像写入与来源并发变化均未拒绝。新增 `tests/archive-base-mirror-actions.test.cjs`，原代码两项均失败，镜像操作列只有编辑和启用，没有正式链接。

修复后，两份测试与14票回归合跑，共13项通过。

服务测试执行真实 ArchiveService 四个方法，使用 Drizzle 生成的 SQL 检查 NOT LIKE 原子保护，并验证本地修改、404及检查后来源变化。页面测试执行实际 ProvidersSection/StaffsSection，在 React 服务端渲染中核对镜像链接、本地编辑启停与新建按钮，查询和Table为隔离边界。未据此宣称生产业务写入或完整浏览器跳转已验收。

## 精确交付

三份现有源码局部增量。

1. `server/modules/delivery/legacy/modules/archive/archive.service.ts`
2. `client/src/delivery/legacy/pages/archives/ProvidersSection.tsx`
3. `client/src/delivery/legacy/pages/archives/StaffsSection.tsx`

两份新增正式回归。

4. `tests/archive-base-mirror-write.test.cjs`
5. `tests/archive-base-mirror-actions.test.cjs`

`base-mirror-protection-15.patch` 仅包含15票三个源码增量，基于14票后的 archive 快照生成，已剔除主集成现有的 ForbiddenException 导入。必须先保留/合入14票，再应用15票补丁。不要用独立树整份 archive 覆盖主树，否则会丢主会话网格写保护。14票的 provider-admission.patch 保留原文件。

## 验证命令

- `node --test tests/archive-base-mirror-write.test.cjs tests/archive-base-mirror-actions.test.cjs tests/provider-admission-sync.test.cjs`，13项通过。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json`，退出0。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json`，退出0。
- `node node_modules/oxlint/bin/oxlint server/modules/delivery/legacy/modules/archive/archive.service.ts client/src/delivery/legacy/pages/archives/ProvidersSection.tsx client/src/delivery/legacy/pages/archives/StaffsSection.tsx tests/archive-base-mirror-write.test.cjs tests/archive-base-mirror-actions.test.cjs --quiet`，退出0。
- `git diff --check`，通过。

本票新增读取步骤只读取目标记录的编号，不扩大任何正式目录写权限。正式维护页面原有访问权限不足时，仍由其现有权限提示处理。
