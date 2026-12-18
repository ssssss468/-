# 取消ERP要求未细分对建单的限制

Status: ready-for-agent
Execution: released (release7719740595681578259 finished @806d234)

2026-12-16用户明确要求先取消截图中的“合同来源需完善”限制，并核查其他需同步修改的模块。

实现：共享erpContractRequirementIssues不再把空值、未知值、需调试未分线上/线下、线下验收未分模板当作创建阻塞；原始值和null保留。createContext和createDelivery复用该函数，两处同步生效。已核实ERP值与本地值冲突仍拒绝；合同真实性/有效性、前端与合同行一致、地址/网格、联系人及施工计划等原校验保留。正常建单仍为pending_project/currentNode=null，不代替用户关联项目，不制造生产工单或通知验证。

上线基准：origin/sprint/default @fcdb22a；release7719734093520407846 finished @c5b1f6c。保留全局签退与节点状态已上线逻辑。

验证：真实ERP服务/字段服务/创建服务的隔离持久化，7组未细分/缺失/未知值可回填并创建待关联；原值及null留存，销售员回显；源冲突与伪造等拒绝继续通过。H5真实脚本回填保留兼容，HTTP失败仍阻止提交。发布后实际125合同create-context GET200回读，无生产建单/发卡。
