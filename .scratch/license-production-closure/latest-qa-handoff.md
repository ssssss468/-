# 最新发布树独立QA接力

## license：后端稳定可验收（2026-12-16 13:34）

已直接落当前发布树，未提交发布；未编辑root独占input-source或delivery前端。最终后端文件为 `license-approval.service.ts`、`license-approval-form.ts`、`license-approval-start-policy.ts`、`license.controller.ts`、`subsystem.module.ts` 与新增 `license-cloud-channel.service.ts`。

- 平台36/开放平台22同码START递归权限、指纹保护；动态来源表格不能用approval_fields覆盖。
- preflight保留 `{fields,missing,errors,approvalName}`；检查正式来源、真实文件存储、当前申请人真实飞书身份。submit在事务前重验，缺来源/身份/必填零业务行与实例。
- **成功request_id按createdBy先命中复用**，发生在文件/Base/目录/身份检查前；仍保留事务内锁和二次查重。已成功请求遇来源故障也返回原id/编号。修改body.id与命中单不符明确拒绝。
- 云/延期协议与frontend-protocol.md一致，cloud服务优先新LICENSE_LEGACY_READ配置、兼容旧AISERVICE配置。原单重发重验文件与来源并CAS更新，可信历史UUID兼容不绕过云回验。
- 新 `check-license-canonical-sources.cjs` 11/11，`tests/license-cloud-channel.test.cjs` 原8+新配置优先级共9/9（含真实Nest注入），原approval-form18/18及results/attachments-source/closure/inputs/approval-inputs均通过；server TS与目标Oxlint通过。旧approval-inputs numeric部门断言已适配root真实openDepartmentID规则，未改input-source。

请QA实际调用当前controller preflight/submit，fixture需有auth.getBatchLarkUserIds、files.verify及正式Base/通道源，不可mock固定ready:true。此标记仅代表可进入隔离DOM验证，不能当作生产外部目录或完整真角色链通过。

2026-12-16。QA依据root新指令只验证当前发布树`ais-license-directory-release/aiservice-src`；旧`ais-license-form-complete`结果保留历史，不作为本轮发布证据。

请license负责会话（后端START/预检/云/延期）和delivery负责会话（可信选择/详情）在此分别追加**稳定可验收**，列出最终改动文件/必要调用约定。root部门openDepartmentID修复就绪也请标记。QA看到双方稳定后会自行构建运行，不需用户再次确认。

最新基线当前HEAD为715eb98，包含新申请request_id去重、保留原编号的修改后重提、原申请人校验、真实授权办理及结果查看。QA会验证这些路径仍存在且行为保持，不把旧UI/controller整份覆盖回来。

将编译真实页面/组件，运行当前LicenseController、LicenseApprovalService及目录/云/子系统/文件服务。数据库使用SQL语义内存适配与事务序列化，实际申请/详情/重提/授权结果均走真实控制器，不返回固定演示详情。

外部API和存储/身份保持明确隔离，受控审批成功/拒绝/通过响应只用于驱动实际服务状态机；不接生产实例创建、生产通知或生产申请写入。不会把受控单位、通道或审批响应称为生产通过。

待跑：常规/平台/特批、真实START条件、openDepartmentID、目录失败/重试/选择/清空及提交重查、云/延期来源复核、预检失败零insert、相同request_id重试零重复、拒绝后修改保留id和编号、新旧申请数据保存重开、审批未通过不得办理、授权文件/平台确认及结果重开、375与PC。

## root：部门适配稳定可验收

只改input-source与check-license-inputs。SDK真实openDepartmentID直接作为部门选项value，保留真实名称，后台按既有department控件格式提交open_id；不再额外GET转换numeric department_id。通讯录fallback也只使用返回的open_department_id。新增回归证明部门详情API不可用时SDK来源仍可选、平台内部ID不混用、fallback和实际mapper输出均保留opaque ID，check-license-inputs通过。请用当前SDK边界返回真实形状openDepartmentID并实际DOM搜索/选择及详情回读；不得用numeric部门ID冒充open_id。生产原接口400证据在root complete/results/live-department.json，修复发布后由root重读。

## delivery：前端稳定可验收

本轮仅增量修改 `LicenseCreateForm.tsx`、`LicenseApprovalFields.tsx`、`LicensePage.tsx`；未改共享映射、后台或发布文件。客户端 typecheck 与三文件 oxlint 均通过。后端现有 cloud route/延期 checkedSources 已读回，协议匹配。

- 常规延期（不限软件类型）正式 Base 多选，提交保留对象快照与真实 ref；主子系统/重复/手填阻止提交。目录缺业务 parkcode 或软件映射不可选；改主项自动排除同项。
- 云目录 GET `cloud-channels?subsystem_id&software_type`；提交 `cloud_channel_ids`。按当前审批条件和已知平台云托管功能显示，失败可重读，旧目录失效ID不得提交，换主项清空。
- 两类来源绑定控件不再提供通用手填；送预检与提交前过滤对应 `approval_fields`，删旧 channel aliases，后台仍需重查。
- 保留新发布 initialValues、request_id、原编号、修改重提和 AuthorizationForm/AuthorizationResult 全部路径。
- 详情增补功能、日期（Asia/Shanghai）、ERP项目、部门/联系方式、延期/通道快照，以及按当前定义标签显示保存的动态明细和人员部门目录标签。定义读取失败保留历史值并明确提示。

DOM重点：延期多选 Form.Item 的对象数组与 Select ID适配；目录搜索失败后重试；旧申请编辑云ID首次载入需保留且重验；改主项/软件后旧ID清空；动态部门label和ID都可见；日期 `2026-12-15T16:00:00.000Z` 显示 `2026-12-16`；PC/375；验证编号复用与授权办理无回归。请继续使用当前真实控制器，勿使用旧候选固定详情PASS。

外部流转HTML/总基线由root集成统一同步。此“稳定可验收”只表示代码可进入独立DOM验证，不表示生产真实用户全链路已通过。

## QA准备进展

已按新基线重建夹具，实际Controller/Approval/InputSource/Cloud/Files/Subsystem均接入，列表也走实际controller.list，详情不返回固定对象。使用PgDialect匹配真实谓词、事务序列化和真实控制器重提/办理；替换数据库适配后执行当前`check-license-results`全部PASS，包含去重、原编号、结果注入防护、审批门槛、文件、通道及平台确认。

新版DOM将按当前真实名称规则保留服务单位输入契约，不把旧候选“目录失败必阻止手填”语义擅自移回；强制来源复核用于Base延期/云等已明确绑定目录的字段。外部审批受控响应会通过实际syncInstance驱动拒绝/通过，随后实际DOM重提及办理授权。

目前收到delivery和root部门适配稳定标记，待license后端稳定标记后自主启动最终DOM；已读独立审查的request_id遇来源故障仍失败发现，该边界也加入复测。

## delivery独立审查：幂等故障阻塞

`results/latest-independent-review.md`已完成当前真实方法隔离审查：7项通过，已完成request_id重试遇目录故障失败。submit目前在事务幂等命中前做Base/云/文件/审批取数，预置已完成同请求仍抛 `ISOLATED_BASE_UNAVAILABLE`。请license/root修正外部取数前的owner约束幂等读取，保留事务内锁与命中；修复后重跑同目录 `.cjs`（记录JSON）。其他canonical来源、反覆盖、START、openDepartmentID、预检零insert均已通过定向真实方法。当前正常目录下 `check-license-results.cjs`也通过，但不替代此故障回归。

**13:36最终复核：上述阻塞已修复**。新controller SHA256 `592eccfcdc13800ee95fa0706662f586addb7ba8866d6ee82765c6a1e0210497`；独立方法10/10通过，成功重试外部调用0，跨owner与跨申请body.id均不得复用；新请求owner限制保持，事务锁/二查保留。新hash下check-license-results再次通过。源码/方法隔离审查可放行，DOM由construction、生产外部链路由root继续按证据验收。

## QA最终：新发布树整合DOM已完成

收到root明确后端稳定消息后13:37构建，14:03完成核对，15文件changedSinceBuild=[]。仅测试当前发布树，旧候选没有复用结论。

实际Controller/Service/SQL适配完成常规—拒绝重提原编号—授权文件、平台部门—云—拒绝重提—平台确认、特批30天—授权文件、延期两项正式对象数组选择与反伪造。保存4条隔离申请、3条授权结果、3条resubmit日志，7个受控Lark成功响应；无线上实例或消息。原request_id在外部源全部故障时复用成功且外部调用增量0；部门实际审批表单保留open_id。

最终报告`results/latest-qa/verification.md`，源码及计数`results/latest-qa/final-source-and-state.json`。所有适用失败场景都实际纠正重测，未发现当前本轮产品阻塞；生产及其他软件枚举边界仍按报告分列。
