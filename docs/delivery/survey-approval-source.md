# 勘察工单审批流：合同到源审批（2026-12-10）

创建页选择销售合同后，后端读取合同的 docNo，以它精确匹配 CRM 销售订单 ERP单据号，通过订单的商机关联 recordId 获取商机名称、商机编号，按名称查询审批同步表并以编号复核。多订单同商机去重；多审批全部展示；同名且编号无法唯一对应则提示歧义。分页读完才返回结果，不模糊匹配，不任取第一条。

数据坐标与最小读取字段：

| 来源 | Base / 表 | 字段 |
| --- | --- | --- |
| CRM订单页（用户指定BaseApp的订单列表） | Ltr8bojQVasP7lscpSdchdwZndg / tbl0vuRmxyQXgiWC（💸销售订单） | ERP单据号、商机、订单编号 |
| CRM商机 | 同一CRM Base / tbl2xnQ5ngxN9hkA（💰商机3.0） | 商机名称、商机编号、关联recordId |
| 勘察工单审批流 | VswwbhMI8ajShCsrhzpcjBHbnve / tbltf8sZJbSGhZl0（勘察工单） | 商机名称、商机编号、申请编号、申请状态、审批流程 |

创建页、PC工单详情、服务商确认的查看工单弹窗共用 DeliverySurveyApprovalService，最多30秒短缓存。API /api/delivery-migrated/delivery/contracts/:id/survey-approvals 限管理角色；服务商确认弹窗由原任务成员范围校验后返回同源结果。执行人员H5不因此取得整条内部审批或CRM菜单的数据权限。

申请编号是审批同步的URL文本，实测同类审批字段的格式为 `[申请编号](完整飞书审批链接)`。保留源链接中的PC/移动端路径和instanceId，用UniversalLink在新页面打开；不重建审批、不复制为本地审批、不用SourceID猜测URL、不用B1勘察业务记录替代审批实例。只接受无用户凭据的HTTPS飞书域名链接。无URL时如实提示。

现场接入核查：CRM样例 AKE-X202612-091 → FSCRM-202612018842 → 商机【万博中心停车场系统增补】，关联recordId reczz28jO2Sx8R7X，商机编号 SJ-26120908reczz28jO2Sx8R7X。指定勘察工单审批表目前0条，故没有可打开的真实对应实例。

当前资料读取应用为【艾服务助手】，应用ID cli_a576adb79db8500b。它可以读取指定审批表，但读取CRM订单和商机被高级权限拒绝（1254302）；当前CLI用户也不是该CRM Base管理员，不能自行配置其高级权限。需要CRM管理员允许此应用读取上表所列CRM字段。业务代码全程只读，不扩大来源权限、不改审批配置，不以用户CLI登录凭据替代线上应用身份。权限未开放时页面显示“源暂不可读取”，不误报无勘察审批。授权后重新读取即可验证。
