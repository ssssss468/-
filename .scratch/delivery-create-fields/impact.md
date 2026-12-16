# 页面与接口影响核查

2026-12-16。远端fetch成功，基点main 6a757d8。最新finished release 7719789162514205883对应42fbf0bbfe4d685606ee00d265059d90452e0dc9，error_logs为空。主仓库本地HEAD过旧，已创建独立detached工作树。桌面attach_worktree返回“Choose a registered linked Git worktree”，目录仍可按绝对路径访问。

| 页面或链路 | 源码依据 | 必须调整 |
| --- | --- | --- |
| PC交付新建 | client/src/delivery/legacy/pages/tickets/DeliveryCreateDialog.tsx，项目名称430，operatorInfo526 | 删除项目名称整项；新字段名、必填标识及创建schema错误 |
| H5交付新建 | client/public/mobile-delivery-home.html，项目名称359—361，operator418—419，validateForm和提交映射 | 删除整项及无效控件引用；新字段名、必填、长度、提交校验 |
| H5提交后详情浮层 | 同一HTML的openTicketDetail | 改运营方信息标签，读取已持久化摘要 |
| PC交付详情 | client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx，operatorInfo508—520 | 编辑必填、新名与只读展示；项目名称继续展示 |
| PC列表编辑 | client/src/delivery/legacy/pages/tickets/TicketEditDialog.tsx | 复用DeliveryFieldsPanel，无需另写表单；需联验弹窗壳 |
| 项目关联整单 | client/src/delivery/ProjectAssociationPage.tsx 394；server/modules/delivery/project-association.service.ts 333 | 同名回显，既有operatorInfo取值已存在 |
| 服务商确认详情 | client/src/delivery/ProviderAssignmentDetails.tsx 23 | 同名回显，复用document.values.operatorInfo |
| H5施工/调试/验收工单详情 | client/src/delivery/legacy/pages/m/components/WorkInfoDetails.tsx | 新增只读运营方/管理方行，已存在项目名称继续展示 |
| 手机资料接口 | shared/delivery-source/mobile-work-info.ts；server/modules/delivery/legacy/modules/ticket/mobile-work.info.ts | 当前缺operatorInfo，需经现有授权资料读取链添加 |
| PC共用执行详情 | PC轨迹复用H5执行展示专项 | 跟随WorkInfoDetails，核对实际消费入口及权限 |
| 公共创建契约 | shared/delivery-source/delivery-fields.ts，manualDeliveryCreateSchema | 必填放在创建边界，保留读取schema兼容 |
| 普通资料保存 | server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts，save及missing | 校验必填及资料缺项提示；拒绝零写入 |
| 变更日志 | server/modules/delivery/legacy/modules/ticket/delivery-change-log.ts | operatorInfo显示名更新 |
| 字段目录 | shared/delivery-source/delivery-field-catalog.ts | 更正旧“非必填”口径 |
| 卡片及跳转 | 全文operatorInfo搜索，未找到卡片正文直接输出该值 | 保留项目名称；卡片落地的关联/确认/执行详情同步 |
| 项目主档与关系 | service-center中的parties、partyRelations及HandoverDialog | 属不同主档实体，不将交付文本字段改名传播为Base主档重构 |

并行事项为provider-fields-transfer、pc-execution-h5-alignment及grid-hierarchy，涉及相同详情、创建和H5文件。采用基于最新远端的局部修改。原票不关闭、不重复派单。
