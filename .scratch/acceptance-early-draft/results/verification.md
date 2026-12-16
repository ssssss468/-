# 验收提前暂存 DOM HTTP 验证

日期：2026-12-16

结果：通过；online、offline_customer 共 10 组步骤通过。

- 实际 React AcceptanceExecutionPanel 经 Vite 内存构建，调用当前源码 AcceptanceExecutionService 和 shared schema。未使用旧 dist 验收服务。
- 平台 SDK 与数据库外部边界隔离：Drizzle 条件及事务适配沿用现有测试，真实服务处理权限、阶段、版本及提交；每次 HTTP 写入持久化至 results/isolated-db.json，两个分支最终数据库另存。上传文件以真实 HTTP PUT 写入 results/uploads，重开下载逐字节核对。
- 调试期上传、备注、暂存成功，不推进工单、不创建正式验收任务。页面提交禁用，绕过页面直接提交 HTTP 400。
- 页面重新导航重建组件后附件及备注保留。PC managerView + readOnly 显示草稿，上传、备注编辑及办理按钮均不存在。
- 非办理人读取、暂存、提交均 HTTP 403，页面无可编辑控件。
- 通过真实 enqueue 启动验收任务，并由隔离夹具切换 currentNode/status 到 acceptance/pending_acceptance；草稿保留，实际页面点击提交，工单 completed、closedAt 有值、revision 2。阶段切换本身未走完整调试上游流程。
- Headless Edge 独立 profile，经 CDP Runtime DOM 操作及截图，无系统鼠标、窗口焦点、原生键盘或用户剪贴板操作。浏览器与 HTTP 服务已退出。

证据：dom-http.json（10组步骤及完整 HTTP 状态/响应）、online/offline_customer 的 early/pc/completed HTML 和 PNG、两分支最终 db.json。

范围限制：仅隔离 HTTP DOM 验证，不代表生产附件平台、真实身份登录、多账号接力或生产全流程验收；PC 验证为实际共用面板 managerView/readOnly，未加载整个PC详情壳。按用户指令未改业务文件、未提交、未发布；本轮仅写 qa 和 results。用户已提供服务14项、任务回归及双端类型通过，本轮未重复执行。
