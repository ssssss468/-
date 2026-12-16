# 01施工派单收口实施与验证

Execution: implemented-isolated-verified-awaiting-integration
Date: 2026-12-16

## 实现

- ProviderAssignmentPage删除调试服务商/人员/交底状态、查询、填写、提交字段和完成态三项；页面标题改“确认施工服务商”。正式表单、共用实体搜索和施工交底组件保留。
- ProviderAssignmentService.complete仅解析并办理施工角色与施工资料；非空debugProviderId/debugStaffId/debugProjectList/debugProjectListUrl旧请求明确400提示刷新。调试资料不再取源、不校验、也不写入/清空。
- 保存只更新施工字段、施工办理人和待施工状态，已有项目关系、子系统及数量、调试/协助角色、调试交底、网格保持。调试角色不再由施工派单兜底覆盖或排新调试通知。
- 派单待办卡和完成卡改为施工事项文案。重复施工提交幂等仍生效，不因历史调试人员与新请求为空发生冲突。
- ProviderAssignmentDetails整单只读组件不改，完整详情仍可查看历史调试信息；用户删除的是派单填写，不是清除历史值。

## 验证

- `node --test tests/provider-grid-fallback.test.cjs`：直接加载真实TypeScript服务，隔离事务数据库和外部身份/通知边界；覆盖保留调试和网格、完整施工成功、旧请求拒绝、无需调试、不查询网格/调试资料、remote/required兼容、日志失败回滚、幂等，以及施工必填/权限/版本保护。
- 双端TypeScript检查通过；本票三个变更文件Oxlint及git diff --check通过。
- dispatch-qa/fixture.cjs构建真实ProviderAssignmentPage和正式UI组件，通过隔离HTTP提供目录和提交；ego DOM操作选择施工单位/人员、填写清单、选择施工交底，验证409填写保留、重试成功、完成态及刷新回显、390px无横向溢出。7条检查证据见dispatch-qa/results.json。
- 未使用系统鼠标、键盘或抢窗口焦点；浏览器空间已关闭，QA服务器已停止。
- 首轮409隔离fixture返回顶层message导致页面显示通用错误，已修fixture为正式error.message契约；未修改产品错误处理。用户填项保留及重试通过。

## 边界

没有生产业务写入、真实发卡或正式Base建档；DOM使用隔离HTTP，不能称为真实平台验收。主会话仍需验证与项目/子系统关联先后交错，以及完整四场景和生产资源。旧provider-grid-fallback测试已按本次覆盖规则升级，原“施工派单后网格兜底覆盖调试人”已不再适用。未提交、未发布。
