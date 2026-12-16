# 真实审批适配结果

Status: ready-for-integration

2026-12-16第二轮已消除“未找到真实常规审批”的限制。此文件覆盖本目录早期协作说明中的历史结论。所有产品代码改动仍在ais-license-approval独立树，没有提交、合并或发布，没有修改生产参数、审批定义或审批人，没有创建生产实例/上传生产审批附件/发送消息。

## 真实常规定义已核实

直接读取既有regular-admin-readonly.json中body.data.info.code，以生产助手GET同一个approval/v4/approvals实例，200/code0，approval_name=常规软件授权流程，status=ACTIVE，50顶层控件。管理台i18n显示名“艾服务软件授权”与该已发布接口名不同，但同一候选code已逐项核实。源码允许这两个精确名称，且要求真实「申请类型」radio控件，不使用名称关键词猜流程。

实际code只保存在本目录regular-code.localprivate.json，此文件由本目录.gitignore排除，不应加入提交。生产GET及证据在regular-definition-readonly.json、read-regular-definition.cjs。原管理台证据来自ais-license-form-complete树的.scratch/license-production-closure/regular-admin-readonly.json与regular-versions-readonly.json。

当前生产原regular参数仍指向平台功能36控件，原platform参数仍指向开放平台接口22控件。主会话集成时需按已核实code调整三类配置，保留原平台功能值和开放平台值，不能覆盖丢失。子会话没有改生产配置。

## START权限采用真实证据

同份管理台privilegeList的START.field.writable含52个顶层/子控件标识，与生产GET的61个含子控件ID全集匹配。已固化license-approval-start-policy.ts，绑定实际code的SHA256及该生产form的SHA256，不存原始code或审批人。仅完全匹配的定义应用该策略，定义变化时明确提示重新只读核实权限，避免沿用同名其他流程权限。

START明确不允许申请人填写逾期金额、逾期账龄、预计回款日期、授权激活码、授权附件、授权说明等后续节点字段。helper对这些控件和通道行的授权附件执行applicantWritable=false，既不会要求申请人伪填，也不会在payload提交。保护原有审批人和节点顺序。

## 已实现字段与接口

LicenseFormValues可选payload兼容主会话，createInstance五参保持，实际以数据库完整已保存applyPayload构造。

definitionFields(applyTypeCode)返回{approvalName,fields,warnings}。
preflight(applyTypeCode,payload,identity)返回{approvalName,fields,missing,errors}。
identity包含真实applyUserName、softwareTypeName，可选licenseCode、createdAt、applyTypeName。动态补充字段统一用approval_fields[真实控件ID]。

常规/特批已映射申请类型、注册类型、软件、品牌、其他品牌、MAC、MPGS与云门禁子类型、永久/限时、日期区间及天数、P600/P500编号、延期项目、通道行、MQTT设备明细、PLMP出库明细及可真实来源的合同金额。业务数字先按已确认9527枚举转语义label，再匹配真实定义option.value，绝不按飞书选项序号猜值。

表格可接受真实子控件ID键或已确认语义键，extension_projects、channel_result、mqtt_device_rows、plmp_outbound_rows映射到各自实际明细。不存在真实数据的必填明细继续明确missing，由正常UI补齐，不能构造空行骗校验。

申请文件由FileService重验owner路径、metadata与字节，下载当前存储URL后调用approval/openapi/v2/file/upload得到审批专用file code。不能把妙搭URL、Drive token或IM file_key冒充审批附件，UI伪造的附件code不覆盖服务端结果。

APPROVED保留applyStatus=1/auditStatus=3，等待主会话真实授权结果办理；批量同步仅PENDING。发起原申请人保护、稳定uuid、进行中实例复用；撤回原申请人及实时PENDING核验，并使用真实实例原approval_code。原sync事务/CAS保护保留。

## 验证

18组scripts/check-license-approval-form.cjs通过。新增真实50控件常规/特批、MPGS/云门禁、P500/P600、限时、延期、MQTT/PLMP明细、START权限保护、零金额和精确名称识别。此前真实36/22控件、条件、附件、幂等、撤回回归全部保留。

scripts/check-license-closure.cjs已通过，APPROVED断言改为待授权并保留迟到状态和事务回滚。服务端tsc、3个TS文件Oxlint和git diff --check通过。

主仓库node_modules遭并行pnpm变更后，只把本树原junction安全改名node_modules-main-link，本树新node_modules junction指向ais-license-production-integration的完整依赖；未修改主仓库依赖。

## 主会话集成仍需执行

把本树的审批service、helper、START策略、两份定义fixture和两份回归脚本合入；读取localprivate中的真实code，通过正常配置调整审批类型参数。接入既有definitionFields/preflight动态表单并验证真实申请人联系方式/单位、保存重开、审批发起及角色接力。MQTT/PLMP真实明细来源缺失仍须正常填写，不能用空表代替。

生产审批创建、审批附件上传和授权最终办理没有在本子任务执行，不能用18组隔离回归声称真实链路已通过。主会话负责已授权生产验证、结果办理和发布闭环。
