# 子系统关联02/03界面交接

2026-12-15，工作目录 ais-subsystem-ui/aiservice-src；不提交、不发布、不写生产。

## 后端／主会话即时契约需求

- 已按真实后端契约使用 `@shared/delivery-source/subsystem-association` 的 `SubsystemAssociationDocument` 与 `subsystemPhotoRules(subsystem).rules`。
- 共享 `DeliverySubsystem` 加入可选 `source`、`missingFields`、`sourceParkcode`、`photoCategories`。影像函数返回兼容原规则的 `key/name/min/max/required/requirement/description` 数组。
- 正式 Base 多标签必须以共享函数返回的规则并集渲染；正式未知标签不走旧默认出入口。legacy 沿用旧分类。UI 已删除原 category 首匹配调用。
- client 的 subsystem-association-contract 已改为 shared re-export，没有重复分类推断或临时 Base 空规则。为本地编译只复制后端共享模块和 delivery-fields，不作为界面 patch 交付。
- `GET/PUT /api/delivery-migrated/delivery/tickets/:id/subsystem-association` 遵循 dispatch。GET 服务失败需明确报错，不能以 items=[] 代替故障。
- PUT 冲突以 HTTP 409 返回；UI 保留选择与原 revision，显式刷新后核对方可重试。
- H5 既有旧卡落点仍渲染 DebuggingExecutionPanel，无新 tab。普通负责人由接口 canEdit 决定；审核/模拟评审入口额外只读。

## 当前实现

共用独立关联区，PC 详情工单信息下与 H5 当前调试执行页接入；Base 多选、搜索、游标翻页、跨页选择保留、取消、失败/冲突保留、刷新；历史 UUID 仅回显。只 PUT 关联 revision 与 IDs，不创建主档、不维护数量。

保存关联后 invalidate PC/H5 工单、资料与执行查询，H5 调试 draft 沿用现有 dirty 保护；关联未保存/保存中合并到 H5 离开保护。

## 验证

2026-12-15：真实 React 组件隔离 DOM/CDP 浏览器验收；无生产请求、发卡、上传或业务写入。PC 外围工单资料编辑器与 SDK 边界被隔离，关联组件、PC详情页、H5调试执行组件、日志组件及 canonical UI 均实际渲染。前14组已通过，追加失权取消场景后最终结果见下。

1. PC 多选、翻页和搜索保留，资料缺失不可选，未保存不写，失败保留。
2. PC 409保留选择、显式刷新核对再保存、重载回显。
3. H5原落点保存，关联脏态禁用其他业务提交，执行query刷新及重载回显。
4. H5已有未存调试草稿在关联保存及执行刷新后保持。
5. 正式Base多标签设备页同时显示出入口和人行门禁影像。
6. H5只读/审核直接读已有执行资料，不调用关联GET。
7. 施工节点只读、历史UUID仅回显。
8. 正式未知分类显示缺项，不默认出入口影像。
9. 现场H5签到前同页保存后显示可用拍照签到入口；没有实际签到/上传。
10. 服务端执行开始锁定、查询故障明确显示并禁止保存。
11. 真实日志组件中文action和summary渲染、非法JSON原文回退、其他action保持原文。
12. PUT成功而刷新失败明确显示已保存事实，无错误“保存失败”反馈。
13. CDP 375px窄屏无横向溢出，截图位于client/ui-tests/subsystem-h5-375.png。
14. 远程pending_subsystem无关联时不能填写/保存实际draft，预约仍可用；保存关联后恢复调试表单。预约、出发本身不因无关联锁定。
15. 勾选未保存后后台canEdit=false，取消仍可用，不能再保存；取消后解除脏态及离开保护。

命令与入口（在本worktree根执行）：

```powershell
node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json
# 退出码0。
node node_modules/oxlint/bin/oxlint client/src/delivery/legacy/components/SubsystemAssociationPanel.tsx client/src/delivery/legacy/components/subsystem-association-contract.ts client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel.tsx client/src/delivery/legacy/pages/ticket-detail/TicketDetailPage.tsx client/src/delivery/legacy/pages/ticket-detail/TicketTimeline.tsx --quiet
# 退出码0。
git diff --check
# 退出码0。

node client/ui-tests/subsystem-association-fixture.cjs
# Vite隔离构建并启动127.0.0.1:5197；保留该进程另开终端运行下条。
# 有既有tailwind.config.ts MODULE_TYPELESS_PACKAGE_JSON警告，不影响构建。
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-subsystem-ui/aiservice-src/client/ui-tests/subsystem-association.ego.mjs')"
# 最终输出passed:15，退出码0。集成重跑时将import绝对路径改为实际集成目录。
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' nodejs -e 'const task=await useTaskSpace("subsystem-ui-isolated");await task.finish({keep:[]});'
# 新round关闭本目标唯一TaskSpace，已实测closed。结束后停止5197夹具进程。
```

浏览器仅使用evaluate页面DOM触发、snapshot、reload、CDP尺寸模拟、截图；没有调用mouse/focus/native keyboard/剪贴板接口。

## 界面交付文件（仅这些文件及本记录）

- client/src/delivery/legacy/components/SubsystemAssociationPanel.tsx
- client/src/delivery/legacy/components/subsystem-association-contract.ts（仅转导出shared，不包含推断）
- client/src/delivery/legacy/pages/ticket-detail/TicketDetailPage.tsx
- client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel.tsx
- client/src/delivery/legacy/pages/ticket-detail/TicketTimeline.tsx
- client/ui-tests/subsystem-association-fixture.cjs
- client/ui-tests/subsystem-association.ego.mjs
- client/ui-tests/subsystem-h5-375.png

## 集成边界与风险

- 只读复制后端shared/delivery-source/subsystem-association.ts及delivery-fields.ts用于本地编译。这两份**不是本界面patch的修改，不要从界面worktree覆盖主集成shared目录**；以backend最终契约为准。
- 没有提交、push、merge、发布；没有改共享基线、在线副本、外部HTML。此三项由主会话集成闭环。
- 本验证为HTTP边界隔离fixture，不等同于真实Base、权限、事务或正式卡片的生产全链路验收；服务端canEdit/lockedReason与409响应必须由后端回归保证。
- 浏览器脚本fixture使用sessionStorage保存模拟服务端关联（按唯一run分区，无清除用户存储）；正式产品组件不使用该模拟存储。
- 主会话已告知scripts/check-task-actions.cjs的mock loader补SubsystemAssociationPanel stub后全PASS，界面工作组按范围未修改scripts。check-needed-mobile-tasks既有施工tab失败由主会话对照旧树核查。
