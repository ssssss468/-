# 交付工单字段与选项多入口核查

核查基点4730e05，线上release7719885539461188634 finished同提交。范围为交付创建、普通编辑、PC详情、项目关联、服务商确认、本人任务详情、手机首页详情、外部调试转派及其完成态。仅源码读取和隔离函数执行，无生产写入或消息。

## 首批可以直接派修的缺陷

### ORD-01　P1　H5选择的服务等级被合同初值静默覆盖

- 用户在手机新建选择SLA-C，提交前再次取合同上下文。若合同有SLA-A，实际POST变为SLA-A，PC创建则保留人工选择。
- 证据为手机页面第1512行先用选择值构造source.serviceLevel，第1542行又执行合同值优先覆盖；PC创建第438行绑定source.serviceLevel并直接提交，第307行以表单结果作为载荷。服务端ticket-flow.service.ts第263—264行把提交值落入manualSource与serviceLevel，故该差异会持久化。
- 已执行真实`submitTicketToApi`函数并隔离HTTP。输入选择SLA-C、合同初值SLA-A，捕获POST为SLA-A。复现命令 `node .scratch/release-readiness/audits/reproduce-order-fields.cjs`，无真实请求。
- 修复应只在初始化时采用可用合同服务等级，提交保持人工选择。旧合同中不在SLA-A/B/C范围的来源文本不得回灌到严格创建枚举中。
- 最高测试切面为PC/H5实际新建表单选择不同于合同初值的选项，提交捕获并服务端重读同一选中值。最低回归可复用本复现函数。
- 修复文件为手机单文件创建页，以及相应H5创建回归脚本。无需修改服务端规则。

### ORD-02　P1　按销售姓名筛选看不到有ERP姓名、无平台ID的工单

- `ticketColumnConditions`的salesName分支仅通过staff.platformUserId匹配source.salesUserId，未查询source.salesName。
- 证据为server/modules/delivery/legacy/modules/ticket/ticket-column-filters.ts第14行。详情和列表投影明确支持ERP仅姓名来源，ticket-support.service.ts第247—262行把salesName作为独立值回传，共享来源schema亦允许仅salesName。
- 对合法记录`manualSource={salesName:'王小明',salesUserId:''}`，界面能显示王小明，但输入销售员王小明会被SQL的staff账号EXISTS过滤掉。该问题不依赖分页或特定生产数据。
- 修复以来源salesName为第一条OR条件，保留ID转姓名和旧salesUserId精确查询兼容。不得改为前端当前页过滤。
- 最高测试切面为列表HTTP查询+真实数据库或SQL执行夹具，覆盖仅ERP姓名、仅平台ID、两者均有、空值及关键字通配符转义。
- 修复文件为ticket-column-filters.ts和对应列表过滤回归。与详情组件修复互不阻塞。

### ORD-03　P2　项目关联页“整单”漏字段且来源兜底分叉

- ProjectAssociationPage第446—485行独立字段数组，没有创建时间、独立项目名称、三类当前服务商、物料编码与清单、关联子系统与ParkCode、施工清单与两类交底。现场联系人和电话仍合并一项，预期施工时间合并且直接输出原始值，空时整项消失。
- ticketView接口第397行只给salesName，无salesUserId和姓名解析兜底；第398行仅values.serviceLevel，其他详情使用values或source；第399行把needConstruction=null当无需施工。对合法历史对象，无值与明确无需混淆，且关联页和详情能读出不同等级。
- 第412行项目负责人取保存的projectManagerStaffId；DeliveryFieldsService第115—132行按当前地址resolveManager。当前/存储负责人来源也需在规范中统一，不能只移动前端行。
- 应吸收既有`.scratch/order-detail-field-parity/issues/01-pc-association-parity.md`，不另建重复父任务。该专项当前是未实施草案，生产release4730e05仍可见这些代码差异。
- 最高测试切面为同工单PC、关联待办、关联完成态的实际DOM与授权HTTP投影对照。补字段应继续走项目关联办理人权限，不能换成管理接口。
- 涉及ProjectAssociationPage、ProjectAssociationService.ticketView及共同只读字段/投影契约。

### ORD-04　P2　H5本人详情缺销售合同、销售员和物料，无法与PC完整核对

- MobileWorkInfo契约及mobileWorkInfo返回没有contractNo、salesName、salesUserId或materialRows；WorkInfoDetails第18—57行也无对应行。单加标签会得到空值。
- 该组件又被协助群派单页复用，所以缺漏同时出现在多个真实入口。compact只删工单号和项目名称属于页内去重，是合理差异。
- 空值全部显示“待来源系统回填”，无施工/无调试/未关联/不适用的未填交底等也落到相同空态。
- 应吸收既有详情一致性02票，扩兼容字段并共用业务展示定义。权限继续取本人/协助专用接口，不开放管理详情。
- 涉及mobile-work.info.ts、mobile-work-info.ts、WorkInfoDetails及其消费者回归。

### ORD-05　P2　手机首页详情把资料链接显示成文字并遗漏物料、子系统和当前节点

- mobile-delivery-home.html第944—979行的独立详情数组没有materialRows、subsystems/ParkCode、currentNode。第960—962行资料URL经过第974行escapeHtml直接写文本，不生成可点击链接。
- 第953行销售员缺真实名称时直接输出平台裸ID，PC则用UserDisplay解析；同一来源记录会在手机变成数字。
- 应吸收既有详情一致性03票，通过共同字段目录生成静态页可消费的字段/链接投影，保持安全HTTP(S)链接及历史无URL名称。不得用innerHTML直接插入未净化业务值。
- 涉及手机单文件详情renderer及服务端兼容展示投影，不能只改链接样式。

### ORD-06　P2　地址下方负责人规则在PC共用详情再次被坐标插开

- DeliveryReadonlyFields第37—40行是服务地址、经纬度、项目负责人，负责人应紧随地址。第37—44行服务信息网格坐标单列导致负责人之前出现一项。
- 同页被PC详情与服务商查看工单复用，所以一次修复应覆盖两入口。H5任务则为地址、负责人、运营方、联系人、电话；手机首页又为地址、坐标、负责人、联系人、电话、运营方。
- 根AGENTS的“创建页取消独立经纬度，详情继续展示”明确覆盖旧收起坐标口径，发布为1ed2b99。旧order-detail-field-parity草案中的普通详情坐标取消条款不能作为本次实施依据。修复仅将负责人紧随地址，详情与编辑继续展示经纬度。H5本人详情是否补坐标应按完整详情授权与最新决定核对。
- 涉及DeliveryReadonlyFields及手机详情共同字段定义。

### ORD-07　P2　项目关联状态标签使用旧通用字典

- ticketView第393行直接TICKET_STATUS_LABELS。PC/H5详情使用getTicketStatusLabel(status,'delivery',currentNode)，后者对pending_internal_acceptance给“待审核”等节点专用文案。
- 同一status/currentNode通过不同入口会显示“待内部验收”或“待审核”。应由同一个交付展示字典投影。
- 修复可并入ORD-03，测试涵盖施工/调试待审核、待关联、待审批和完成态。

## 字段和选项已核对的相同项

- PC/H5服务等级选项均SLA-A、SLA-B、SLA-C，问题是ORD-01提交覆写，非选项集合不一致。
- 施工要求均合同只读，需施工/无需施工。调试统一需调试/无需调试，旧remote归需调试。
- 验收共享四枚举online/offline_customer/offline_ours/none，中文为线上验收、线下验收-客户模板、线下验收-我方模板、无需验收。创建并非强制非空。未发现这组当前静态选项不同。
- PC/H5现场联系人和联系方式均自由文本必填，没有仅11位手机号规则。运营方/管理方已从两个创建入口移除，普通编辑只读，由实际调试人专用接口维护。
- PC/H5创建禁止直接填写施工/调试/协助三类人员，创建后按正式派单/关联职责回填。当前服务商确认页已移除调试人员与调试交底，来源旧注释不代表仍有输入。
- 施工/调试交底目录已分purpose；外部调试转派页会要求有效调试交底并保存完成态快照，保留请求id与revision。该专用转派页只显示必要办理摘要，不属于完整整单详情，不能为“一致”强塞全部敏感字段。
- 服务商“查看工单”与PC基础、服务与物料部分已共用DeliveryReadonlyFields，保留外层合同名称、角色和验收附件属于授权任务专属字段。

## 最高测试切面与修复拆分

1. 同工单、同角色，PC详情/项目关联/服务商查看/本人H5/手机首页，比较字段标签、枚举文案、顺序、值、空态、链接和重开结果。不同角色仅比较其获授权的共同字段。
2. PC/H5新建选择SLA-C且合同SLA-A，实际HTTP提交并重新读取必须仍SLA-C；测试source为空/旧文本/人工未选及合同切换异步响应。
3. ERP仅salesName记录，通过服务端列表查询命中，不依赖staff有同名行。
4. 生产SC-067可只读复核现状，修复验收还需字段丰富的隔离样本覆盖多物料、多子系统、仅用户ID、空值、需/无需分支、自由文本电话、长地址与URL。

建议派工分为共同详情契约/PC关联、本人H5投影、手机首页renderer、创建等级、列表姓名筛选五个可独立验证的纵切面，最终联合验收依赖前五项。其中前三项承接已有详情一致性四票，不重复创建父任务。

## 未宣称完成的项目

这份报告是4730e05源码与隔离复现的核查结果。既有SC-067证据为历史只读证据，本子代理未重新登录生产、未执行真实业务回填、未验证真实手机硬件。本子代理只新增审计文档和隔离复现脚本，未改产品代码、未提交或发布。
