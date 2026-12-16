# 02 独立验证

仅QA与02结果文件由本代理维护，不修改业务代码、tests服务测试、共享文档或发布状态。

已读 ego-browser SKILL.md，并运行当前 `ego-browser skill`（v2.3.1，完整结束标记）。用户明确要求不干扰系统输入，本专项使用独立headless Edge协议验证。采用独立 `--headless=new` Edge 配置与CDP，仅 Runtime/DOM/Page/Emulation 协议，不调用系统输入、不抢焦点、不连接用户浏览器。

`entry.tsx`直接导入实际 DebuggingTransferPage 与 WorkInfoDetails；仅 SDK axios 边界替换为 loopback axios，真实 HTTP 调用真实 DebuggingTransferService 与 DebugTaskNotificationService。fixture必须复用01导出的 `tests/debugging-transfer.test.cjs`，不得复制或改写业务逻辑冒充真实服务。

新人员接口应实例化真实 MobileWorkController.detail，调用实际 mobileTasks 授权与 mobileWorkInfo 投影。身份/档案/字段文档等依赖可隔离但不能硬编码本次资料作为接口结果；字段必须从同一个已写入工单读取。

隔离范围：内存事务/持久outbox（进程内持久，非生产SQL）、A1/A5目录、群成员身份映射、SDK传输、飞书发卡传输。通知payload必须由真实通知服务构造，记录receiver/card/uuid/type和发送时已持久化状态；不得调用生产群和生产转派。

## 运行顺序

1. `node .scratch/external-debug-briefing/qa/build.mjs` 构建真实React及正式CSS到qa/public。
2. fixture导出可用后启动 `server.cjs`，只监听127.0.0.1。
3. `run.cjs` 启动独立headless Edge并运行DOM/HTTP场景；输出results/02-dom-http.json与qa/evidence。
4. 新增S25—S27通过loopback一次性GET503验证首次读取、填写后重读、POST成功后回读三种恢复；原26项连同新增3项完整重跑。读取/提交期间检查重读按钮、两个Select及Submit全部禁用，恢复不重复POST或发卡。
5. `finalize.cjs` 汇总源码/bundle哈希并核对qa/build-page-hash.json记录的构建页面源码与最终源码一致。

A14生产群实收、真实跨账号登录和文件打开始终单独记为未实测。
