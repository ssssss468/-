# 19 授权异步办理完成后保持当前分页

Status: ready-for-agent
Execution: implemented-verified

## 确认的问题

真实LicensePage在第1页发起撤回或重新发起，办理请求尚未返回时切换到第2页。办理成功后的旧处理器调用`load()`，其默认参数引用发起办理时闭包中的page=1。它会重新请求第1页并使较新查询序号接纳旧页数据，而分页指示仍停在第2页。

通过可控延迟的真实页面组件复现，撤回及重新发起的成功场景均出现错误刷新参数`page=1`。失败场景原先可以保留当前分页，无需改动。

## 本批修改

仅修改产品文件`client/src/delivery/legacy/pages/licenses/LicensePage.tsx`。

新增currentPage ref，在正常筛选查询重置页码和分页切换时同步更新。未显式传页码的load读取该ref，因此办理完成的旧闭包可以读取用户当前页。列表数据、错误和loading继续使用既有请求序号保护。筛选依旧在每次load时读取当前真实表单值。

## 验证

- `red.json`保存原代码结果。撤回成功和重发成功均失败于“完成办理后刷新当前页”，两组失败反馈场景通过。
- `result.json`保存最终四组共30项DOM检查。每组均在办理请求挂起时提交新筛选，然后切换到第2页。成功回调发送`page=2`及最新筛选，列表内容和分页指示一致。失败回调明确反馈，未新增旧页查询，当前行、筛选和页码保留。
- 实际LicensePage、Ant Design表单、按钮和分页正常运行。平台HTTP为隔离的可控Promise，无生产请求。
- TypeScript客户端检查、LicensePage Oxlint通过。
- 既有`tests/license-list-filters.test.cjs`四组服务回归通过。

## 复跑

在主集成树根目录启动隔离服务。

```powershell
node .scratch/release-readiness-license-action/fixture.cjs
```

另一终端执行。

```powershell
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-release-readiness/aiservice-src/.scratch/release-readiness-license-action/browser.mjs')"
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-release-readiness/aiservice-src/.scratch/release-readiness-license-action/finish.mjs')"
node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json
node node_modules/oxlint/bin/oxlint client/src/delivery/legacy/pages/licenses/LicensePage.tsx
node --test tests/license-list-filters.test.cjs
```

本批没有提交、推送、发布或生产业务操作。浏览器测试仅使用页面脚本，不操作系统鼠标或焦点。
