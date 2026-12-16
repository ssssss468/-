# 软件授权输入与表单修复结果

日期为2026-12-16，执行树为ais-license-inputs/aiservice-src。仅修改独立树，未提交、合并或发布，没有生产业务写入、审批实例或消息。

## 已实现

- 服务单位改为可输入真实单位全称的AutoComplete，原必填保留，不默认任何公司。旧专用单位目录可提供建议，失败明确提示且可重试，重试不清除用户填写。服务端trim、非空、200字与控制字符校验，按旧源码保留艾科智泊别名转全称。
- 已核旧el-select没有allow-create。但旧testForm仅证实非空校验，未证实后端目录成员约束，当前飞书定义为input。按主会话明确调整范围，不把目录不可达当作禁止用户填写真实单位的硬规则。
- 新增LicenseInputSourceService，仅POST旧get_company_list读取，支持服务端LICENSE_LEGACY_READ_BASE_URL（含/api/前缀）和LICENSE_LEGACY_READ_TOKEN，默认旧内网地址，8秒超时，60秒成功缓存、5秒失败缓存、显式重试、无过期成功数据兜底。不会代理旧写接口。
- options接口异步合并真实审批定义的软件/功能选项与单位来源状态。软件数字仅使用旧源码已确认0—6及8云门禁。MQTT软件标签忽略空格后进行同义匹配，仍验证正式Base真实子系统与真实项目，不改来源/角色。
- 支付渠道调整原因恢复旧独立6项字典，修复误用非艾支付渠道原因。非艾支付进件入口申请显示并校验同义原因分支。当前点停功能名兼容互斥规则。延期扩展字段仅在延期注册时显示。
- 一个申请周期useRef保留request_id（UUID），失败/重复点击复用，成功后生成新UUID。catch兼容error.message与message，保留已保存编号提示。验证必填失败不再产生未处理Promise拒绝。
- 合同客户/业务员、起止时间通过hidden Form.Item注册，避免程序回填字段在validateFields取值时丢失。

## 集成接口

controller新增第五构造参数inputSource，SubsystemModule已注册。options(body?:{refresh?:boolean})为async。submit只增加一行来源名称标准化，主会话负责提交整体一致性，可手动拣入该行。

已有check-license-closure和check-license-attachments-source受控测试已更新新增依赖与async options。新增scripts/check-license-inputs.cjs覆盖新行为。审批服务文件未修改。

## 真实证据与边界

- 当前对旧http://10.12.1.80:9527/api/admin/license_apply/get_company_list只读请求8,017ms超时，没有真实company_list。公司建议来源仍未连通，不声称目录已通过。
- 现有审批快照中服务单位为input且options为空，内部人员/经销商/其他属于申请人单位类别，不是公司目录。
- 看到审批侧approval-coordination.md指出现有regular实际为平台功能定义、platform为开放平台定义。输入侧approvalOptions当前从regular读取软件/申请功能（现况可提供真实平台功能建议），主会话纠正审批配置后建议将该字典服务同步通过审批侧definitionFields(applyType)取选项，避免错配定义名称。
- 审批侧新增definitionFields/preflight的申请人额外动态字段尚未在本表单呈现。真实联系方式、单位类别、部门/日常跟进人员须主会话集成该契约，人员/部门不能允许随意猜填ID。常规审批未找到、附件专用上传等审批侧问题由主会话合入，不能据本报告称全部授权流程跑通。

## 验证

- node scripts/check-license-inputs.cjs通过，覆盖目录解析、去重、缓存、失败清空/重试、手填名称不依赖目录、别名/格式校验、真实定义形状映射及原因/互斥校验。
- node scripts/check-license-closure.cjs通过。
- node scripts/check-license-attachments-source.cjs通过，包含保存后详情回显和Base来源保护。
- 客户端/服务端typescript-native类型检查通过，改动文件Oxlint与git diff --check通过。
- 实际React表单隔离DOM使用ego-browser page.evaluate操作，未调用系统鼠标、focus或系统键盘。确认单位输入非disabled、可输入真实名称，切到平台分支仍保留，选择支付渠道调整显示旧正确6项原因，点击目录重试保留填写与条件原因。全部是隔离fixture，未当作生产通过，未创建审批。
- DOM操作记录为dom-01.mjs至dom-05.mjs。任务空间已经finish关闭。

## 仍待主会话

集成审批动态字段、正确流程路由、preflight和幂等提交后，重新完整保存/刷新/创建真实审批验证。外部流转说明HTML及总基线由主会话按最终整体行为统一更新，避免并发覆盖。

## 第二轮补充资料实现与验收

本轮按主会话续派完成正常申请页动态审批补充资料，不新建竞争规格，不改审批服务或controller。新增client/src/delivery/legacy/pages/licenses/LicenseApprovalFields.tsx、shared/delivery-source/license-approval-fields.ts和scripts/check-license-approval-inputs.cjs，更新LicenseCreateForm与LicenseInputSourceService。

已对齐主会话GET approval-fields?apply_type和POST approval-preflight。定义加载失败明确提示重试，不拿旧定义冒充当前定义。界面按真实业务名称填写，不显示widget技术ID。已有业务字段通过名称转换为当前实际选项，新增字段写approval_fields，过滤过期和受保护身份控件。申请人、编号、创建时间和审批附件继续由服务端负责。

补充字段支持真实文本、单选/多选、日期/日期范围及嵌套明细行。按照定义AND/OR及is/is_not显示条件字段。内部人员显示部门，经销商显示经销商名称。可填写联系方式和日常跟进人员。ERP订单明细等按真实定义子字段逐行填写，不预置任何虚构数据。未支持的必填控件会明确报错，不静默跳过。

人员目录复用AuthorizationSDK.search，再优先使用其employeeID或AuthNPaasService.getBatchLarkUserIds转换，绝不拿现有UserSelect的全局larkUserID冒充审批user_id。部门优先用真实openDepartmentID调用contact.v3.department.get得到department_id，平台没有openDepartmentID时从contact.v3.department.children读取应用可见完整分页目录并按名称筛选，不猜数字ID。已删除部门剔除。姓名/部门展示名称存于approval_field_labels以供重开，审批值仍为真实ID数组，UI不接受tags或任意ID输入。

需要主会话新增的唯一目录路由为POST approval-directory，Body {kind:'user'|'department',query:string}，调用inputSource.approvalDirectory(kind,query)，保持aiservice_admin。返回{items:[{value,label}],message?}。source service构造器在db后新增AuthorizationSDK和AuthNPaasService，现有模块的全局平台注入模式沿用已有AdminPermissionsController和LicenseApprovalService。接口细节亦在inputs-interface.md末尾。

建议审批descriptor保留multiple:Boolean(widget.option.multi)。目前客户端contact缺省单选、department缺省多选，与本轮两份真实定义一致。主会话应确保审批helper将正式Base/合同来源值与服务端身份作为权威，避免调用者通过approval_fields覆盖来源事实。

验证已通过

- check-license-approval-inputs.cjs覆盖真实搜索结构、缺身份用户排除、企业内用户转换、部门身份核对、缺openID时官方目录分页回退、删除部门排除、缺权限明确失败、条件显隐、标点等价选项映射、过期/受保护控件过滤。
- check-license-inputs.cjs继续通过。
- 客户端/服务端类型检查通过。因并发操作将共享node_modules包移到.ignored，本轮只重建输入树本地链接并用--preserveSymlinks true验证，没有修改共享依赖。改动文件Oxlint及git diff --check通过。
- 使用真实审批快照中的申请人单位类别、部门、经销商名称、联系方式、日常跟进人员和ERP明细字段元数据，对实际LicenseApprovalFields组件进行隔离React DOM验证。使用page.evaluate模拟点击和填写，无系统鼠标/焦点/键盘控制。内部人员分支选真实目录形状的受控人员/部门、填写表格后保存，刷新后姓名/部门和明细回显。技术widgetID及原始人员ID均不在可见文字中。切经销商后部门字段移除，空经销商名阻止保存，填真实文本形状后保存成功，已保存approval_fields不再包含隐藏部门值。
- 隔离证据在supplement-dom-01.mjs至supplement-dom-10.mjs、inputs-approval-browser-fixture.cjs和supplementary-dom-result.json。受控值仅用于隔离组件验证，没有当作真实生产数据或生产审批通过。浏览器任务空间和本地fixture已关闭。

剩余边界为主会话路由集成后实际生产目录取数及整单审批提交。目录scope contact:department.base:readonly的生产可用性尚未以真实路由验证，不能据隔离通过宣布开通。常规审批定义本身及外部授权结果仍由主会话与审批侧继续闭环。

### 第二轮最终增补

主会话已真实修正三类审批配置，本输入树已同步调整approvalOptions，软件选项只从regular常规流程读取，平台func_list只从platform平台功能流程读取，分别读取并缓存，避免回退旧8项。输入测试已区分两个定义验证取数归属。

已读取审批侧真实常规50控件结构，已有申请类型/注册类型/品牌/MPGS与云门禁子类型/天数/授权时间/MAC及项目编号等不再显示第二套重复控件，使用既有业务值映射参与显示条件。申请类型/软件/注册类型等受保护值不作为额外控件覆盖。特批金额控件提供真实金额输入，与审批侧现有amount编码一致。START策略排除的结果和后续节点字段由服务端descriptor过滤，不要求申请人伪填。

第二轮实际需要主会话拣入六个文件

- client/src/delivery/legacy/pages/licenses/LicenseCreateForm.tsx
- client/src/delivery/legacy/pages/licenses/LicenseApprovalFields.tsx
- shared/delivery-source/license-approval-fields.ts
- server/modules/delivery/legacy/modules/subsystem/license-input-source.service.ts
- scripts/check-license-approval-inputs.cjs
- scripts/check-license-inputs.cjs

controller接口只缺POST approval-directory，{kind,query}直接调用inputSource.approvalDirectory(kind,query)，其余GET approval-fields及POST approval-preflight已按主会话现有路由对齐。第二轮没有修改controller或审批service。可拣入，结果已写完。

## 第三轮原申请修改后重提

本轮只修改LicenseCreateForm.tsx并增加隔离浏览器验证文件，没有修改controller、Page或审批service。对外新增可选props为initialValues?:Record<string,unknown>与onSaved?:()=>void，无props仍为原普通创建入口。

initialValues直接接受已保存申请payload及id。兼容详情中的apply_type_code/software_type_code及申请类型名称，限时日期字符串转Dayjs供真实RangePicker显示，保留合同客户、销售、时间和未注册历史payload字段。已有file_list及动态approval_fields/展示名称直接回填，合同和原子系统显示原保存业务名称。正式Base引用仅复用原存subsystem_ref，保留其projectIds等原属性，不构造新正式来源；缺原Base引用时仍必须重新选择真实子系统，后端照常重新核验。

提交体固定id=initialValues.id，仍走相同preflight和submit。一个编辑周期生成新request_id，失败/重复提交复用同一个键，避免沿用原创建键阻止合法修改。成功后重置键并触发onSaved()，由主会话关闭编辑modal与刷新。修改后的表单值覆盖原值，未挂载的历史payload不丢，清空的附件列表和明确修改值会覆盖原值。

实际React DOM验证已经完成，证据为inputs-edit-browser-fixture.cjs、edit-dom-01.mjs至edit-dom-05.mjs、edit-dom-preflight.json及edit-dom-result.json。

- 原申请id、Base引用及其projectIds、子系统名称、合同项目名称、已有附件和日期成功回填。
- 修改真实文本形状的单位、联系方式、经销商名称、MAC，并通过真实RangePicker修改起始日期。
- 受控第一次提交409，页面保留全部填写与附件。第二次重试使用同一request_id、同一原id，预检及保存收到修改后数据，未注册历史字段保留，成功回调只调用一次。
- 刷新后单位、MAC、联系方式、动态字段、日期、原子系统label与附件均保持。
- 再次编辑移除原附件并提交，使用新的编辑周期request_id和原id。保存后刷新仍无该附件，其他修改保留。

所有数据与保存均在本地隔离fixture，未创建生产申请或审批，没有当作生产链通过。仅page.evaluate操作DOM，没有系统鼠标、焦点或系统键盘控制。任务空间和fixture服务已关闭。

最新版客户端类型检查、单文件Oxlint和git diff --check通过。本轮主会话仅需再次拣入LicenseCreateForm.tsx，并按约定接Page修改入口和body.id后端保护。原申请人、允许状态0/5/6、并发实例保护和原编号复用由主会话实现，不在此组件放宽。
