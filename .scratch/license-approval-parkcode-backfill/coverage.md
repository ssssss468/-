# 页面与数据影响核查

核查日为2026年12月16日。远端基于81fdca1，最近finished发布7719794544927755279，提交bc15b7a，error_logs为空。本轮只写规格与任务，没有开发或写入生产数据。

## 数据链路结论

授权申请表保存当前parkCode、审批实例编号和申请payload。正式新申请的Base子系统引用保存在payload.subsystem_ref中，顶层subsystemId仍是历史SQL UUID兼容字段，没有交付ticketId列。不能直接按这个UUID找正式Base，也不能从项目名称选工单。

正式工单将base:rec...子系统引用保存于deliveryFields.subsystemIds。DeliverySubsystemReader从Base“业务系统parkcode”返回正式值，“来源parkcode”另作待核实展示。全局目录及项目子系统页也读取同一Base。故需向原申请明确选择的正式子系统自动回写，原有关联工单自然从该记录取得编码。

用户补充的子系统管理截图所框ParkCode列，正是SubsystemsPage读取的“业务系统parkcode”。本需求首先填充这一正式字段，工单在此后通过原关联取得值。页面上的“只读浏览”继续表示用户不在目录中手动修改，受批准审批驱动的服务端自动回填属于本次明确授权的业务写入。

现有BaseRepository通用write只接受EntityKey，而subsystems属于ProjectResourceKey，不能仅在审批同步中直接调用通用write并假定可用。应新增限定字段、限定审批来源的业务写入能力，复用正式读表映射及缓存失效，验证实际应用身份权限。不可放开两个档案浏览页面的人工写入入口。

## 必须修改或联动验证的页面

| 页面或入口 | 当前实际情况 | 本次处理 | 工单 |
| --- | --- | --- | --- |
| 软件授权申请列表 | 有车场编码筛选，列表列未完整展示当前编码与回填状态 | 补当前编码、回填结果，审批完成后的查询和刷新取得最新值 | 01、03、04 |
| 软件授权查看详情、原申请重开 | 编码主要来自申请payload或本地列 | 当前结果与原申请值分开，显示来源、目标、时间及行级状态；查看审批依据受现有权限控制 | 01—04 |
| 软件授权创建、修改重提 | 从正式Base选择主子系统和延期行，再回填编码 | 原始申请保留，打开及重新选择读取最新正式值，旧草稿不得覆盖已回填编码；保留原编号与实例切换保护 | 01—04 |
| 软件授权结果办理 | 审批通过后显示待授权，真实结果单独办理 | 只读展示最新编码及回填结果，不能因编码已回填自动完成许可发放 | 01、03、04 |
| PC交付工单详情“工单信息” | 有正式子系统关联面板；基本资料主要显示名称 | 逐子系统显示正式parkcode，原记录身份不改变，不增加工单级单一编码 | 01、04 |
| “查看工单”弹窗 | 与PC详情共用核心字段展示 | 共用组件一起显示子系统编码，重开及来源刷新一致 | 04 |
| H5“我的工单”详情与展开资料 | MobileWorkInfo.subsystems目前仅字符串名称列表 | 加结构化子系统信息并兼容旧名称数组，手机按项显示编码及缺值 | 04 |
| PC/H5工单子系统关联面板 | 已展示正式编码与来源编码 | 正式回填后刷新候选及已选项、服务端读取缓存，不能重置未提交关联选择 | 01、02、04 |
| PC/H5调试“设备调试” | 按子系统展示正式parkcode，PC共用H5执行编排 | 统一刷新当前正式值，避免保留旧空值或同一编码覆盖所有项，保持调试草稿和权限 | 01、02、04 |
| PC工单轨迹及施工/调试审核查看 | 共用执行组件，也有已提交快照 | 当前信息同步，已提交快照不被改写；若同时显示当前码须明确属于当前资料 | 04 |
| 子系统管理列表与详情 | 直接读取Base正式编码、来源编码，有搜索与缓存 | 保持只读，自动回填后刷新与编码搜索可见 | 01、04 |
| 项目档案“子系统”页签及子系统详情 | 与全局目录共用SubsystemCatalogService | 同源更新并刷新，不能只修交付页造成项目页仍空 | 01、04 |
| 后续授权选择器、延期明细和云通道选择 | 按正式Base编码取目录和通道 | 用新正式值重新取数，旧编码的通道选项清空并重新校验；不因此承诺旧9527网络已恢复 | 02、04 |

## 保持原用途的入口

- PC/H5交付工单新建不加审批前必须填写parkcode的门槛，也不增加授权申请必需ticketId的额外阻塞。
- 面向客户的扫码评价或验收页不额外暴露内部审批编号、授权表单或回填管理操作，既有显示只做兼容回归。
- 无明确Base关联的旧SQL子系统、历史独立授权记录不按同名自动迁移。
- 同一正式子系统关联多个工单时，各工单读取同一当前正式值。历史执行提交快照继续保持原提交内容。
- 不新增飞书消息或审批流程字段，不因回填而推送与本需求无关的卡片。

## 定位清单

以下位置用于开发核对，正式规格和工单正文不固定文件路径。

| 层面 | 已核代码位置 |
| --- | --- |
| 审批实例同步与状态早退 | server/modules/delivery/legacy/modules/subsystem/license-approval.service.ts 的 syncInstance、syncPending |
| 自动同步节奏及手动同步入口 | server/modules/delivery/legacy/modules/subsystem/license.controller.ts 的 onModuleInit、sync |
| 授权正式目标解析 | server/modules/delivery/legacy/modules/subsystem/license-subsystem-source.service.ts |
| 授权表字段 | server/modules/delivery/legacy/database/schema.ts 的 licenseApply、licenseFlowLog |
| Base正式子系统读取与写入边界 | server/modules/service-center/base.repository.ts、subsystem-catalog.service.ts |
| 工单正式子系统引用 | server/modules/delivery/legacy/modules/ticket/delivery-subsystem-reader.service.ts、delivery-fields.service.ts |
| H5基本信息结构 | shared/delivery-source/mobile-work-info.ts、server/modules/delivery/legacy/modules/ticket/mobile-work.info.ts |
| 授权PC及手机宽度表单 | client/src/delivery/legacy/pages/licenses/LicensePage.tsx、LicenseCreateForm.tsx |
| 工单信息与查看弹窗 | client/src/delivery/legacy/pages/ticket-detail/TicketInfoCards.tsx、TicketDetailPage.tsx，以及其共用核心字段组件 |
| 手机详情与共享执行 | client/src/delivery/legacy/pages/m/components/WorkInfoDetails.tsx、DebuggingExecutionPanel.tsx |
| 已选及候选子系统 | client/src/delivery/legacy/components/SubsystemAssociationPanel.tsx |
| 两类档案入口 | client/src/delivery/legacy/pages/subsystems/SubsystemsPage.tsx、client/src/pages/service-center/ProjectResourcesPanel.tsx |

## 已发现的遗漏风险

1. 只改本地授权申请parkCode列，工单依然从Base读取空值。
2. 只同步PENDING或审批状态变化，已通过但第一次外部回填失败的申请永远不再处理。
3. 直接使用历史subsystemId或按名字查目标，写错项目或正式记录。
4. 逐行表单顺序或名称变化，主项与延期项串填。
5. 页面直接展示旧申请payload，数据库已更新但用户仍看到旧编码。
6. 开放通用Base写入开关代替限定业务权限，破坏目录只读约定。
7. 并发修改与外部Base非事务写入未登记中间状态，实际部分失败仍显示整单成功。
8. 把旧草稿、源parkcode、审批通过或当前编码自动回填当成有效许可已发放。
