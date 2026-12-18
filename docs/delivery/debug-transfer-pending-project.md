# 待关联项目调试转派与禁止原因

2026-12-17用户明确取消“待关联项目不能调试转派”限制，并要求不能转派时说明原因。本批已发布：release7720097045580172515 finished @57713051a1986bc97bff017361a7fa381183142c，error_logs=[]。

- 待关联项目、尚无projectId时，需调试工单允许原授权人员内部或外部调试转派。
- 权限仍为管理人员、本单施工服务商、当前内部主调试人员。人员目录、revision、事务、外部群成员与交底资料校验保持。
- 转派不推进工单节点，不关联项目，不赋予提前执行或验收权限。无当前调试服务商时，外部转派仍要求先指定，接口返回明确原因。
- 待验收及终态、无需调试、非交付、其他节点或缺失项目等禁止原因由服务端返回reason。PC转派弹窗与手机调试转派区显示原因；接口失败和读取中分开处理。
- 待关联项目的reassign和external-transfer通知可送出，其他初派、施工及协助通知规则保持。变更后的旧人员通知仍会取消。

验证：`node --test tests/debugging-transfer-pending-project.test.cjs tests/debugging-transfer.test.cjs tests/debugging-transfer-reason-ui.test.cjs`共21项通过。双端类型、全仓Oxlint、Nest219和Vite6462通过。新增3项服务测试先在旧实现全部失败，再在新实现通过；2项UI测试渲染真实React组件并检查具体原因、加载中和接口失败。

测试通知使用隔离fixture，未发送生产通知、未改生产工单，真机及生产真实转派未验收。

发布时保留最新协助调试提前指派和手机首页/筛选更新，30项相关回归、双端类型/Oxlint/Nest220/Vite6463通过。生产SC-065/061未关联项目由canTransfer=false变true；SC-067仍禁止，返回“本工单无需调试，不能转派调试服务商”。三单状态、节点、项目、调试方式和revision均未变。PC详情及commit对应前端资源HTTP200，包含具体原因显示逻辑。最终证据见.scratch/order-detail-field-parity/transfer-publication.md。
