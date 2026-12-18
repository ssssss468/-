# 03 · 服务商确认集成与回归

## 集成范围

- 远端基线同步到 `origin/sprint/default` @ `862efb3`，随后合入 01 分源与 02 搜索实现。
- 集成分支：`feat/briefing-source-search`；01/02 快照分别来自 `feat/briefing-source-01`、`feat/briefing-source-02`。
- 冲突集中在 `ProviderAssignmentPage.tsx` 与 `provider-assignment.service.ts`，已保留 01 的按用途分源和 02 的服务端模糊搜索、服务端归属校验。
- 页面同时使用两套 `project-lists` 请求（`purpose=construction` / `purpose=debugging`）和四个 `BaseCombobox` 字段。
- 保存契约增加施工/调试服务商 ID，服务端校验服务商准入、人员启用及人员归属；存储键保持不变。

## 验证

- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json` PASS。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json` PASS。
- `node node_modules/oxlint/bin/oxlint . --quiet` PASS。
- `$env:NODE_ENV='production'; node node_modules/@nestjs/cli/bin/nest.js build` PASS。
- `$env:NODE_ENV='production'; node node_modules/vite/bin/vite.js build --config vite.config.ts` PASS，仅保留既有 chunk 体积/Vite 配置提示。
- `node scripts/check-briefing-files.cjs` PASS，覆盖施工/调试分源、交叉拒绝、联动清空、保存回填与详情/H5静态渲染。
- `node scripts/check-provider-assignment-search.cjs` PASS，覆盖服务商/人员关键词搜索、分页、按服务商过滤与服务端保存归属校验。
- `node server/modules/delivery/provider-search.spec.ts` PASS，3 tests / 3 passed。
- `node --test tests/provider-grid-fallback.test.cjs tests/delivery-task-routing.test.cjs` PASS，16 tests / 16 passed。

## 阻塞与边界

- 本地无法读取用户截图中“施工管理组工作台底表/交底资料”页的真实 URL；当前生产调试分组 `DEBUG_BRIEFING_FILES` 为空，未伪造调试链接，也未复用施工清单。
- 因此真实需调试工单在调试资料来源补齐前，确认页会显示“暂无调试交底资料”，服务端也会拒绝调试资料提交。
- 施工/调试分组结构、提交校验和回显已完成；取得真实调试文件链接后只需补维护 `DEBUG_BRIEFING_FILES`，不需要改流程。
- 本地未发布，未修改生产数据。
