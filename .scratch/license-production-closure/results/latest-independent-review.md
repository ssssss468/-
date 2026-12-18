# 最新发布树独立审查

状态：最终复核通过，先前1项阻塞已修复，2026-12-16 13:36（Asia/Shanghai）。本审查任务未修改产品文件。当前真实方法10/10通过，源码/方法隔离审查可放行；独立DOM、生产scope及外部真实办理另行验收，不能由此报告代替。

## 历史阻塞与修复复验

初次审查时 `LicenseController.submit` 先 files.verify → checkedSources（Base/云取数）→ service_company → preflight，才进入事务识别相同 request_id。已经保存成功的相同请求在目录短暂故障时仍先失败。

初次复现使用真实 `LicenseController.submit`：同owner、同request_id、applyStatus=3及原编号；Base边界抛 `ISOLATED_BASE_UNAVAILABLE`，当时失败。license组随后增加外部取数前 `createdBy+request_id` 只读查重，非0状态直接返回原id/编号，并检查显式body.id匹配；原事务锁与二次检查保留。**13:36按新controller hash重跑，此用例通过**。状态0仍走正常校验/发起，未被成功重试捷径绕过。

新增定向调用证明：仅带同owner request_id而不带新表单字段也返回原记录，外部服务调用0次；同request_id但显式另一申请ID拒绝；另一owner不能命中原申请；非owner新request修改仍拒绝；同owner审批中换request_id修改拒绝。无重复申请、无多余日志。

## 当前真实方法定向验证

调用当前源码的 LicenseController、LicenseSubsystemSourceService、LicenseCloudChannelService、LicenseInputSourceService 及 buildLicenseApprovalForm；仅SQL语义内存适配、Base/SDK/HTTP外部边界隔离，无生产网络、写入和通知。SQL内存适配器复用当前仓库测试的函数，不复用旧控制器class或固定detail。

| 检查 | 结果 |
| --- | --- |
| SDK openDepartmentID直接返回真实label/value，部门详情API故障不影响直通，mapper保持open_id | PASS |
| 云真实来源解析覆盖客户端parkcode，HTTP调用使用正式业务parkcode，重查得到canonical名称/编码 | PASS |
| 云失效/跨来源ID、重复ID、对象代替ID | 均拒绝 |
| 延期Base真实档案覆盖客户端名称/编码；主项、重复、仅来源parkcode缺业务parkcode | canonical通过，异常均拒绝 |
| 两类来源绑定approval_fields覆盖 | mapper明确报错，实际构造值仍来自canonical |
| 平台START策略与已归档实时定义hash一致，日常跟进人员不再进入申请人字段、云明细仍可填 | PASS；仅定义/mapper验证，不冒称生产发起通过 |
| 预检缺联系方式；直接submit仍在进入事务前拒绝 | PASS，事务0次/申请insert0 |
| 已完成request_id重试遇新目录故障 | 修复后PASS，原id/编号复用，外部调用0 |
| 成功重试不依赖新表单/身份目录；跨owner与跨申请标识不得复用 | PASS |
| 非owner修改与审批中换request_id修改 | 均拒绝，无日志与状态改动 |

新hash下另重跑当前仓库 `scripts/check-license-results.cjs`，exit0：正常目录下重复request_id、原编号重提、owner限制、申请结果注入保护、审批未通过不得办理、真实文件验证边界和详情回读均保留。新故障场景由独立脚本另外覆盖。

## 源码审查

- `submit` 保留事务内advisory锁、createdBy+request_id匹配，修改需原owner且仅5/6状态，原id/编号保持，状态CAS失败拒绝；新增来源/preflight位于新写入事务前。成功请求重试现在先命中存储记录，事务内二次校验也保留。
- `authorizationResult` 仍先检查真实APPROVED实例、通过CAS结束并事务写日志，重试不重复日志；前端仍使用新发布AuthorizationForm/AuthorizationResult，不存在旧候选审核按钮覆盖。
- 前端云effect第一次拿到合法Base引用时context为空，不会清除原申请cloud_channel_ids；之后主项/软件改变context时清空。chooseSubsystem同时显式清空，目录重新读取存在取消标志，旧响应不会覆盖新来源。云必需时未ready/失败/失效ID都拦截提交。**以上为源码检查，DOM由construction组实际验证**。
- 延期对象数组来自正式选择，手填旧值需重选；通用两类控件已排除，submit过滤对应extras并删除旧channel覆盖aliases。后端另有canonical和mapper拒绝保护。
- 详情读取后台保存payload，新增function/ERP/日期/部门/明细；ISO日期按Asia/Shanghai转换，保留0/false；动态人员部门使用approval_field_labels显示名称及真实ID，不产生`[object Object]`。授权结果、附件、激活码及意见保持。失败元数据读取会提示并保留历史值。需DOM验证多选对象适配、部门回显、375视口和重提首次载入。

## 来源指纹

最终JSON记录完整SHA256。其中controller为 `592eccfcdc13800ee95fa0706662f586addb7ba8866d6ee82765c6a1e0210497`；approval.service为 `5d6e5b760c923127c5eb7888492866a5e41a6cdb241cc6c74d3657102b0adce7`。旧controller `690206...` 的FAIL只保留历史，不再是当前结论。若产品hash继续变化，需按变更影响重跑。脚本逐项记录失败，最终10项全部为true，不以进程exit0冒充全通过。
