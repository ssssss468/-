# 调试节点三票集成验收

Execution: completed

2026-12-15，开发工作区 C:/Users/AZP-G0568/.codex/worktrees/ais-debugging-nodes/aiservice-src。

服务端新增 scripts/check-debugging-inspection-service.cjs，运行真实 DebuggingExecutionService 的 get 和 command，仅数据库与身份边界采用隔离夹具。45 条断言通过。覆盖无需施工、旧规则提交、新规则缺件、有件跨节点读取、审核及刷新回显、施工内部身份白名单、外派请求绕过拒绝、施工附件替换拒绝、双说明必填及归一化、回单重新校验缺件、权限与版本冲突、远程和现场签到差异、异常来源附件路径与坏数据、回单提交后锁定。

浏览器采用实际 React 执行面板及 SDK/HTTP 隔离边界。通过 ego-browser 对 localhost 夹具进行 26 条 DOM/CDP 断言。覆盖下拉选项、双说明显隐、填全后允许完成、暂存刷新恢复、改回正常后删除旧说明、施工附件只读链接、完成现场核查、混合子系统说明、培训时长90分钟、培训缺签字仍拦截、内部与外派、缺件与历史豁免、读取失败重试、只读视图。没有生产写入或真实通知。

390×844 CSS viewport 截图已核对，文件为 verify/external-inspection-mobile-390.png 和 verify/readonly-inspection-mobile-390.png。前者展示不一致、非我司施工不合格、双说明与施工清单只读链接，后者展示只读视图。ego TaskSpace 已 finish 关闭。

全程未操作系统鼠标、键盘或窗口焦点。首次 headless Playwright 等待 getByLabel 精确定位超时，改用已观察到的 DOM 标签结构后，通过 ego-browser 完成上述验收。此定位问题没有改动产品代码。最终浏览器验收通过，无剩余测试阻塞。

浏览器构建入口 scripts/check-debugging-inspection-browser.cjs 只生成隔离夹具，执行不会启动其他浏览器。复现过程保存在 ego-round-01 至 ego-round-06.mjs。本地静态夹具服务监听127.0.0.1:5187，父会话可以在验收后结束对应进程。

边界仍包括生产手机真机定位、拍照、真实上传下载、客户扫码和生产完整施工提交未实测。已有 requirementsReady=false 生产前置闸门保持原状。

测试资源清理完成。已核对进程命令行后停止自建夹具 Node 服务 PID 48096，127.0.0.1:5187 已无监听。
