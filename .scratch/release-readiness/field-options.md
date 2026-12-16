# 字段及选项目录

按当前共同模型导出。完整可机读字段、类型、枚举及关联目标见inventory.json。条件字段实际显示与必填继续依据执行任务及权限，不能把模型中的全部字段当作每个场景均必填。

| 模块 | 字段 | 类型 | 必填 | 只读 | 选项或关联目标 |
| --- | --- | --- | --- | --- | --- |
| 项目档案 | 项目名称 | text | 是 | 按角色 | — |
| 项目档案 | 项目编号 | text | 否 | 是 | — |
| 项目档案 | 项目状态 | select | 否 | 是 | 初始化、服务中、服务完结 |
| 项目档案 | 详细地址 | textarea | 是 | 按角色 | — |
| 项目档案 | 省 | text | 否 | 是 | — |
| 项目档案 | 市 | text | 否 | 是 | — |
| 项目档案 | 区／县 | text | 否 | 是 | — |
| 项目档案 | 所属服务网格 | link | 否 | 是 | 关联 grids（单选） |
| 项目档案 | 项目指定接单负责人 | link | 否 | 按角色 | 关联 staff（单选） |
| 项目档案 | 默认接单负责人 | link | 否 | 是 | 关联 staff（单选） |
| 项目档案 | 售后责任归属 | select | 否 | 按角色 | 我方网格负责、服务商负责、待核实 |
| 项目档案 | 售后负责经销商 | link | 否 | 按角色 | 关联 providers（单选） |
| 项目档案 | 接单负责人来源 | text | 否 | 是 | — |
| 项目档案 | 关联服务商 | link | 否 | 是 | 关联 providers（多选） |
| 项目档案 | 备注 | textarea | 否 | 按角色 | — |
| 运营／使用方 | 主体名称 | text | 是 | 按角色 | — |
| 运营／使用方 | 统一社会信用代码 | text | 否 | 按角色 | — |
| 运营／使用方 | 地址 | textarea | 否 | 按角色 | — |
| 运营／使用方 | 状态 | select | 是 | 按角色 | 有效、停用 |
| 运营／使用方 | 备注 | textarea | 否 | 按角色 | — |
| 运营／使用方 | CRM客户ID | text | 否 | 按角色 | — |
| 联系人 | 姓名 | text | 是 | 按角色 | — |
| 联系人 | 电话 | text | 否 | 按角色 | — |
| 联系人 | 所属单位 | link | 否 | 按角色 | 关联 parties（单选） |
| 联系人 | 状态 | select | 是 | 按角色 | 有效、停用 |
| 联系人 | 备注 | textarea | 否 | 按角色 | — |
| 联系人 | CRM联系人ID | text | 否 | 按角色 | — |
| 服务商 | 服务商名称 | text | 是 | 按角色 | — |
| 服务商 | 联系人 | text | 否 | 按角色 | — |
| 服务商 | 默认接单负责人 | link | 否 | 按角色 | 关联 staff（单选） |
| 服务商 | 承接类型 | multiSelect | 否 | 按角色 | 施工、调试、维保、巡检、维修 |
| 服务商 | 对接电话 | text | 否 | 按角色 | — |
| 服务商 | 准入状态 | select | 否 | 按角色 | 待准入、已准入、暂停合作 |
| 服务商 | 服务区域 | link | 否 | 按角色 | 关联 grids（多选） |
| 服务商 | 备注 | textarea | 否 | 按角色 | — |
| 服务人员 | 姓名 | text | 是 | 按角色 | — |
| 服务人员 | 电话 | text | 否 | 按角色 | — |
| 服务人员 | 人员类型 | select | 否 | 按角色 | 内部、外部 |
| 服务人员 | 所属服务商 | link | 否 | 按角色 | 关联 providers（单选） |
| 服务人员 | 所属部门 | text | 否 | 按角色 | — |
| 服务人员 | 状态 | select | 是 | 按角色 | 在岗、休假、停用 |
| 服务人员 | 备注 | textarea | 否 | 按角色 | — |
| 服务网格 | 网格名称 | text | 否 | 是 | — |
| 服务网格 | 网格编号 | text | 否 | 是 | — |
| 服务网格 | 地域范围 | text | 否 | 是 | — |
| 服务网格 | 省 | text | 否 | 是 | — |
| 服务网格 | 市 | text | 否 | 是 | — |
| 服务网格 | 区／县 | text | 否 | 是 | — |
| 服务网格 | 网格负责人 | link | 否 | 是 | 关联 staff（多选） |
| 服务网格 | 协作人员 | link | 否 | 是 | 关联 staff（多选） |
| 服务网格 | 状态 | select | 是 | 是 | 有效、停用 |
| 服务网格 | 所属镇街 | text | 否 | 是 | — |
| 服务网格 | CRM同步状态 | text | 否 | 是 | — |
| 服务网格 | 最近同步时间 | text | 否 | 是 | — |
| 服务网格 | CRM来源链接 | text | 否 | 是 | — |
| 运营／使用方关系 | 所属项目 | link | 否 | 按角色 | 关联 projects（单选） |
| 运营／使用方关系 | 运营／使用方 | link | 是 | 按角色 | 关联 parties（单选） |
| 运营／使用方关系 | 负责范围 | text | 否 | 按角色 | — |
| 运营／使用方关系 | 关系确认状态 | select | 是 | 按角色 | 有效、待核实、停用 |
| 运营／使用方关系 | 生效日期 | date | 否 | 按角色 | — |
| 运营／使用方关系 | 结束日期 | date | 否 | 按角色 | — |
| 运营／使用方关系 | 变更说明 | textarea | 否 | 按角色 | — |
| 项目联系人关系 | 所属项目 | link | 否 | 按角色 | 关联 projects（单选） |
| 项目联系人关系 | 联系人 | link | 是 | 按角色 | 关联 contacts（单选） |
| 项目联系人关系 | 对接运营／使用方 | link | 否 | 按角色 | 关联 parties（单选） |
| 项目联系人关系 | 项目职责 | multiSelect | 否 | 按角色 | 运营联系人、使用方联系人、现场联系人、报修联系人、验收联系人、服务商对接人、技术联系人、其他 |
| 项目联系人关系 | 主要联系人 | checkbox | 否 | 按角色 | — |
| 项目联系人关系 | 允许提单 | checkbox | 否 | 按角色 | — |
| 项目联系人关系 | 关系确认状态 | select | 是 | 按角色 | 有效、待核实、停用 |
| 项目联系人关系 | 生效日期 | date | 否 | 按角色 | — |
| 项目联系人关系 | 结束日期 | date | 否 | 按角色 | — |
| 项目联系人关系 | 变更说明 | textarea | 否 | 按角色 | — |

| 交付或执行字段 | 选项及说明 |
| --- | --- |
| 服务等级 | SLA-A、SLA-B、SLA-C |
| 验收要求 | online = 线上验收、offline_customer = 线下验收-客户模板、offline_ours = 线下验收-我方模板、none = 无需验收 |
| 设备清单是否一致 | 一致、不一致 |
| 不一致说明 | textarea |
| 施工结果 | 合格、非我司施工不合格、我司施工不合格 |
| 异常说明 | textarea |
| 培训开始时间 | datetime-local |
| 培训结束时间 | datetime-local |
| 是否验收正常 | 是、否 |
| 验收人 | 文本 |
| 验收时间 | datetime-local |
| 验收结果 | textarea |
| 移交内容说明 | textarea |
| 客户评价时长（分钟） | number |

交付保存键共30项。保存键中包含地址派生、角色及历史兼容字段，页面显隐按最新规格。

`manualSource`、`serviceLevel`、`orderNo`、`projectManagerStaffId`、`province`、`city`、`district`、`town`、`serviceAddress`、`longitude`、`latitude`、`operatorInfo`、`operatorPhone`、`parkingContact`、`parkingContactPhone`、`plannedConstructionStart`、`plannedConstructionEnd`、`constructionStaffId`、`debugStaffId`、`constructionProjectList`、`constructionProjectListUrl`、`debugProjectList`、`debugProjectListUrl`、`assistDebugStaffId`、`constructionChecklistUrl`、`constructionDraft`、`serviceMaterialCode`、`subsystemIds`、`subsystemCounts`、`acceptanceFiles`

施工影像固定项、预算正数量动态项、调试条件照片和验收附件限制见audits/field-matrix-execution.json。四类软件系统模板与最新正式编号见audits/catalog-latest.md。
