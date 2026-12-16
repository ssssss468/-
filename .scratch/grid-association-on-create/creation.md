# 正式项目与子系统创建实现

Execution: implemented-service-verified-awaiting-integrated-ui-and-production

## 实现

- GridAssociationCreateService / GridAssociationCreateController提供任务内受限创建；root已注册到TicketModule。
- 授权复用ProjectAssociationService.authorizeGridTask、gridReferences、assertGridProject，不给旧群成员或其他网格员旁路。
- 子系统创建及选项复用SubsystemAssociationService.preparationPermission，真实调试资料出现后不能继续创建；执行状态/版本同时复核。
- 项目复用正式PC的definition/validateValues及ProjectSetupService.prepare；真实地址识别与本人管理的正式网格比对，售后责任、经销商及其在岗人员归属校验一致。
- 以应用身份写入正式Base项目表/子系统表的batch_create，不写旧SQL子系统表。请求UUID派生稳定client_token，SQL请求指纹/正式recordId提供恢复；同请求不同内容拒绝，重复成功只记一次日志。
- 正式档案新建与保存工单关联分开；回读失败保留正式对象标识及重试恢复能力，不更改工单角色/主节点/状态。
- 子系统新建表单提供正式名称、软件类型、解决方案标签和备注；ParkCode与授权有效期保持空值。解决方案至少一项且必须同时存在于真实Base选项及现行formalPhotoCategories映射，避免创建后无法关联。
- GridAssociationCreate组件按kind读独立选项。项目选项不依赖子系统schema，软件类型按真实文本输入；HQ/经销商责任及人员选择均可办理。useRef同步挡双击，400/403可继续修改重试，模糊结果锁定原内容以同请求恢复。发起前把请求UUID和内容按ticket/kind/project保存sessionStorage，关闭或刷新后恢复同一次请求，成功清理；不能写浏览器存储时不发送创建。
- 审查修复：scope补齐pending_construction与pending_debug_approval；项目已关联禁止另建项目，仅原已成功请求可恢复。项目写入前按全部实际字段核对schema，并校验建档来源存在“交付工单”正式选项。

## 真实来源核查

2026-12-16，CLI user读正式Base字段返回91403。随后直接使用现有生产应用tenant身份只读读取项目与子系统fields，均code0，未输出任何凭证，也未创建生产档案。脱敏证据：creation-schema-evidence.json。

软件类型实际为text而非预设单选；正式子系统不存在旧SQL的“产品类型”“系统软件”字段，故不按旧SQL字段猜写。项目/子系统真实归属字段及已知选项已核实。读取成功不代表已证明生产写权限。

## 验证

`node --test tests/grid-association-create.test.cjs`：27组PASS，直接运行真实创建服务和共享schema；数据库、外部Base为明确隔离替身，覆盖：

1. 正式项目表写入与回读，不推进工单。
2. 同请求重试复用、只记一次。
3. 同请求变更内容拒绝。
4. 他人/旧revision/已开始调试预先拒绝。
5. 跨网格地址拒绝。
6. 必填/未知字段拒绝。
7. 正式子系统归属/空ParkCode及有效期。
8. 跨项目拒绝。
9. 跨网格子系统拒绝。
10. 字段漂移与无效标签拒绝。
11. 创建成功回读失败后恢复。
12. 外部缺写权限明确失败。
13. 创建选项取真实schema。
14. 项目选项独立于子系统schema。
15. 无执行分类不可创建。
16. 已有实际调试资料时选项与创建都锁定。
17. 无任务权限先拒绝。
18. 字段无权限/表不存在/结果不完整失败。
19. 并发同请求稳定外部幂等键与唯一审计。
20. 待施工仍可创建准备档案。
21. 待审批回填可在统一权限允许时准备。
22. 项目已关联禁止另建，原成功请求仍可恢复。
23. 首次写后与重复恢复的回读403均转换可恢复502，前端保留请求。
24. 写后缓存失效403仍保留请求。
25. 外部已写入而审计事务400失败，以同一外部幂等键恢复，不重复建档。
26. 重试时前置权限变化也不能丢弃已发请求。
27. 前端仅明确未发写入的400/403允许重新编辑；502/503、网络断开及可能已创建标记保留UUID。

双端类型检查、所改产品文件Oxlint、diff空白检查均通过。完整页面DOM由root主集成办理，生产创建及正式回写验收未做，本代理没有发布、提交或生产业务写入。

## 独立审查P2修复：写后错误不得丢恢复键

review-verify.cjs原复现有效：外部创建完成且ledger已含recordId，base.get返回403会导致前端误判写前失败并清除请求UUID。本次已补持久writeAttempted标记（在发送外部写请求之前落盘）与整个创建/恢复流程的错误归一。只要存在writeAttempted或recordId，包含首次回读、重试回读、缓存失效、审计事务失败、重试前置权限失败在内的错误均返回HTTP502及creationMayExist:true；ledger核查本身失败时保守返回可恢复502。原请求UUID与内容保留，可恢复同一外部记录。

前端通过共用canReplaceGridCreationRequest判断错误，除502/503等错误外，也拒绝清除带creationMayExist标记的400/403响应。未曾发送外部写请求且确定前置校验400/403，仍可解锁修正填写。新增5组真实服务/前端错误策略验证全部通过。
