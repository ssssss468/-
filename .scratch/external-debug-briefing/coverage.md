# 页面、数据与通知影响核查

基点48cb94f，核实线上release7719856740485991692 finished @3b0e629，相关转派文件线上与远端一致。主会话只读核查，不触发真实转派或飞书推送。

| 模块 | 当前情况与本次要求 |
| --- | --- |
| PC详情三个服务商字段 | 已有字段旁转派及内部/外部选择；本次入口不重复改造，只回归有效请求与刷新。 |
| 外部群卡页面 | 当前只能选人员，交底只读。新增可信调试资料选择和预填、失败恢复、完成/重开结果与链接。 |
| 共享外部转派契约 | 当前仅debugProjectList只读，完成POST仅staffId。扩展选项、URL、结果字段，输入按服务端目录校验。 |
| 转派事务 | 保留群成员、请求revision、来源人员、准入、状态；共同更新角色+交底name/URL，CAS待办失败必须全回滚。 |
| 持久通知 | 群请求不改当前人员；填写成功才排个人卡。完成待办中留本次资料快照，历史请求不显示后续其他转派的资料。 |
| PC详情资料 | DeliveryFieldsPanel已按debugProjectList/URL展示链接，验证保存回读正确，不另造副本。 |
| H5本人整单详情 | WorkInfoDetails及mobileWorkInfo已读相同字段，验证新人员能读且旧人失权；不绕过业务前置允许执行。 |
| 初次服务商确认 | 已有调试资料单选及正式调试6条目录。复用来源，施工4条不得混入。 |
| 内部与协助转派 | 本次不改其业务规则，服务回归防漏。无账号外部人员仅提供可交接原单链接，不宣称个人推送成功。 |
| 旧历史/过期待办 | 纯文本保留只读，新回填须有效选项；过期不能提交、不能读取当前敏感资料。 |

## 源码定位

- `client/src/delivery/DebuggingTransferPage.tsx`
- `shared/delivery-source/debugging-transfer.ts`
- `server/modules/delivery/legacy/modules/ticket/debugging-transfer.service.ts`
- `server/modules/delivery/debug-task-notification.service.ts`
- `server/modules/delivery/briefing-files.config.ts`
- `server/modules/delivery/provider-assignment.service.ts`
- `client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx`
- `client/src/delivery/legacy/pages/m/components/WorkInfoDetails.tsx`
- `server/modules/delivery/legacy/modules/ticket/mobile-work.info.ts`

## 验证边界

以真实页面→HTTP→真实转派及通知服务→隔离持久化形成一次闭环。真实生产群卡收取、外部新账号登录、文件平台权限和真实现场后续办理不靠隔离身份模拟认定通过；生产数据与通知不为测试擅改。发布与未实测分别记录。
