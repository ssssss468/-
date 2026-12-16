# 独立增量审查

Date: 2026-12-16
Execution: final-review-pass-isolated-boundary
Scope: 施工派单之外的本批产品差异；只读审查，不实际发卡或建档

## 待修复发现

### P1 — 施工派单后“待施工”阶段不能新建子系统

`GridAssociationCreateService.scope`允许的施工状态遗漏`pending_construction`。但`SubsystemAssociationService.lockedReason`已明确允许该状态，关联页`canAssociateSubsystems`为true从而展示“新建子系统”；用户施工派单成功后状态正是`pending_construction`，点击新建会在create-options返回403，直接调用create-subsystem同样403。这使“施工派单前后均可继续网格准备”在实际最常见状态断开。

证据：本目录review-repro.cjs直接复用正式创建服务隔离测试fixture，将真实ticket状态改为pending_construction即可稳定获得403且无Base写入。建议scope复用既有preparationPermission，或把该状态纳入并补回归。

### P2 — 新建子系统不在当前候选页时无法自动选中

`SubsystemAssociationPanel`收到createdReference后只在`doc.items`当前搜索/分页结果找该对象；找不到就直接return。父页创建完成仅invalidate当前query，未清空搜索/分页，也未把已创建对象直接送入选择集合。因而用户在有搜索条件或第二页时新建、或项目已有超过20条时新档案不在当前页，创建成功后表单关闭但新记录未选中，不出现保存关联的dirty状态，承诺“创建并选择”未兑现。

建议通过创建回调传入完整最小对象加入known/selection，并以正式单条回读验证；或用createdReference直接发单条查询，而不是依赖当前页。测试当前候选页不包含createdReference的路径。

### P2 — 不确定创建结果关闭表单后丢失恢复请求ID

`GridAssociationCreate`的requestId和所有填写值仅存在组件useState。外部创建超时或创建成功回读失败时attempted=true，只禁用字段；“关闭并保留已创建档案”仍允许onCancel，父页setCreating(null)卸载表单。重新点击新建生成全新UUID，原请求及payload无法恢复；刷新/返回同样没有离开保护或持久化。若之前实际创建成功但未保存关联，新一次相同填写会以不同client_token重复创建正式主档，违反同一请求恢复及不重复建档要求。

建议在本单/类型/项目范围保存未决requestId与payload并支持恢复，或阻止丢弃未决创建且提供正式查回入口；普通未提交填写也应接入已有离开保护。需要覆盖“上游写成功但响应丢失→关闭/刷新→重新进入→恢复同一正式记录”。

## 已排查

- client_token放在batch_create请求params，UUID格式，与当前安装飞书SDK类型契约一致；没有证据表明该参数位置错误。
- 创建服务已增补真实subsystem preparationPermission调用，当前不报告早先读取期间短暂存在的权限检查缺口。
- 子系统保存施工阶段保留原status且不写handler/currentNode；事务再次复核版本、节点、项目和权限，未发现本批直接回退施工执行的证据。
- 正式ParkCode读取仍取业务系统parkcode，未使用来源parkcode冒充。

本轮未修改他人产品文件。以上定位仅列有代码触发路径的P1/P2，修复后应重审。

## 修复复核（2026-12-16 20:35）

- P1已修：创建scope加入pending_construction，审批等待pending_debug_approval亦允许。review-verify.cjs分别验证两个状态的options与真实create服务成功，不改工单节点/角色/状态；正式创建服务22项回归通过。
- “其他页新建未选中”P2已修：Panel接收createdReference和createdName，不再依赖doc.items，正式保存仍走服务端验证。独立真实组件fixture让items为空，模拟创建其他页对象后出现可保存选择并提交正确ID，已回显保存结果。
- “关闭/刷新丢请求”P2针对503/不确定错误已修：创建组件在请求前存sessionStorage，恢复同一requestId和payload。独立DOM验证“503→关闭→重新打开→刷新→重新打开→相同请求重试成功”，UUID及完整payload相同，成功后存储清理；证据review-qa/results.json。该浏览器及服务器已关闭。

### 尚待修复：同一未决恢复问题的HTTP403分支

创建组件catch仍对全部HTTP400/403直接删除sessionStorage并更换requestId。服务在Base创建成功、recordId已持久化后，还会调用base.get回读，飞书资源权限/读权限失败由共同LarkOpenAPI层映射403；因此403不能保证创建未发生。review-verify.cjs附加真实服务复现：写入成功1次且ledger有recordId，随后get抛ForbiddenException，最终接口确实返回403。

此时前端清理恢复信息，用户重试将用新UUID重复建档。本项仍属原第三个P2，不能仅凭503恢复测试关闭。建议服务把“已发出外部创建后的失败”统一转为带可恢复语义的502/409，或响应明确created/requestPersisted标志让前端保留同请求；不能单凭400/403状态判定可新建另一个请求。普通写入前校验失败可明确允许解锁表单。

## 最终复核（2026-12-16 20:40）

结论：本轮审查发现的1项P1和2项P2均已修复并复验；在已审范围内未发现新增有证据的P1/P2。此前各阶段发现与“尚待修复”段保留为审查历史，以本最终结论为当前状态。

- 创建服务引入recoverableRequest，发送Base创建前持久化writeAttempted；创建后回读/缓存/审计事务错误，以及已发请求后权限变化，均以502和creationMayExist标记保留恢复语义，不能让写后403误变成可更换请求的前置错误。
- review-verify.cjs已更新为最终预期：pending_construction及pending_debug_approval成功；写入成功后首次与第二次回读403均返回502，正式写入仅1次；恢复读取后同请求取得原对象，仍仅写入1次。旧review-repro.cjs保留历史失败复现逻辑，不再作为通过检查。
- 正式创建服务测试最新27项全部通过，新增写后403、缓存403、审计400及权限变化恢复；实际前端共享canReplaceGridCreationRequest对502和creationMayExist均保留原UUID，仅明确未写入400/403允许替换。
- 最终组件重新构建独立DOM验收：当前候选items为空时其他页新建项可选中并保存；502带creationMayExist时关闭/重开、刷新/重开仍保留同一UUID和完整payload，重试成功后清理。最终证据覆盖review-qa/results.json，共5项。
- 检查ProjectSetupService从ServiceCenterModule导出、TicketModule复用导出依赖，没有继续重复声明provider。ProjectAssociationPage的409分支主动刷新关联元数据并保留choice/chosen，正常重试采用更新后的revision。
- git diff --check通过。此次独立复核未写入生产业务、发卡或建档；实际React组件使用隔离HTTP，服务测试使用明确外部边界替身，不能替代真实平台角色收卡和正式Base写入验收。独立浏览器空间与QA服务器均已关闭。
