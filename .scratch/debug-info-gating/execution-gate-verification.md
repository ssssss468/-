# 调试执行与推送安全边界验证

日期：2026-12-17
分支：`codex/debug-info-gating`
范围：仅执行与推送安全边界，不改 `TicketDetailPage`、`ProjectAssociationPage` 等页面入口。

## 改动

- H5 `DebuggingExecutionPanel` 在 `punch('depart')`、`saveVisit(true)`、`confirmCheckout` 入口先复核三字段，定位、上传和网络请求不再先执行；`return`、预约和普通草稿保存保持原口径。缺失提示统一带 `/delivery/associate/:id`。
- 服务端实际动作 `depart/sign/task/receipt/temporary` 在版本复核后、审批保护前复核项目、非空子系统和非空运营方；`save/appointment/return/correctArrival` 保持原口径。实际到访补卡按三字段复核，协助工时纯记录不拦截。
- 旧 `PUT /debugging/tickets/:id/operator-info` 保留，但已有实际调试执行状态时拒绝；准备期草稿仍可保存。
- 普通个人执行卡、身份核对卡和转派补发在未齐时改为准备卡，不输出执行链接或执行文案，并取消原执行任务；齐备路径保持原执行卡。外部转派完成响应和完成详情在三字段未齐时不返回 `executionUrl`，返回 `preparationRequired:true`。

## 通过

- `scripts/check-debugging-inspection-service.cjs`：213 项真实服务隔离断言通过。
- 三字段/执行/转派/通知/关联相关专项 Node tests：141 项通过，包含新增三字段缺失 15 组动作、历史保护缺字段、旧运营方执行锁、通知准备分流、身份卡拦截和外部回填无执行链接。
- `client/ui-tests/debug-required.test.cjs` 未纳入通过数：3 项失败来自当前工作区中另一代理的页面改动/既有建单表单脚本边界，与本轮门禁文件无关，未还原或修改对方文件。
- 服务端 TypeScript、客户端 TypeScript、Oxlint、`git diff --check`、Nest build 222 files 通过。
- `npm run lint` 因环境 `spawn EINVAL` 未执行；直接执行仓库 Oxlint 通过。

## 边界

- `scripts/check-provider-identity.cjs` 在当前工作区因既有“施工派单不再填写调试人员或调试交底资料”业务校验失败，未计入本轮通过数。
- 本地仅隔离测试和构建，无推送、发布、生产写入或用户鼠标控制。\n
- 合并远端首页账号和建单改动后，客户端 Vite 6466 modules 构建通过。
