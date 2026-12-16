# 01 · 施工/调试交底资料按用途分源验证

## 结果

- 2026-12-16：`node scripts/check-briefing-files.cjs` PASS，覆盖施工/调试分源返回、施工资料提交调试用途被服务端拒绝、清空调试服务商清空调试人员与调试资料、保存回填与五处展示面静态渲染。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json` PASS。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json` PASS。
- `pnpm exec oxlint . --quiet` PASS。
- Nest `node node_modules/@nestjs/cli/bin/nest.js build` PASS；Vite `node node_modules/vite/bin/vite.js build --config vite.config.ts` PASS。构建只有既有 chunk 体积与 Vite 配置提示。

## 边界

- 施工分组沿用已确认的 4 个 PDF。本地无法取得施工管理组工作台 Base 应用凭证和最新分表坐标，因此调试分组保持为空，未把施工清单复用或伪造为调试选项。
- 静态配置本身不会产生读取失败；页面已按用途区分 loading、空列表、错误与重试状态，来源改为远端失败时重试入口可直接生效。
- 调试分组为空期间，服务端会拒绝所有调试交底资料提交；需调试工单在来源补齐有效记录前无法完整提交。
- 本增量未提交、未合并、未发布。
