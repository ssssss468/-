# 详情最新裁决与允许的展示差异

Status: ready-for-agent
Execution: implemented-verified

本记录覆盖本批早期“详情继续显示经纬度”的实施依据。已重读工作区总基线顶部2026-12-16详情一致性开发验证覆盖，以及ais-order-detail-parity独立树的spec.md、verification.md和共同readonly-details模型。最新用户批准四票明确取消普通只读坐标，保留基础信息首位、手机精简、正式子系统编号及来源码。本次仅在本批三个只读展示文件增量删除坐标行，地图、编辑内部坐标及原投影数值保留。

## 对照来源

- 工作区`.workbuddy/tasks/艾服务-需求流程基线.md`顶部“详情一致性开发验证最新覆盖”明确取消普通只读坐标。
- 同一基线v3.106明确任务详情摘要四项不重复，空可选行隐藏。
- ais-order-detail-parity/.scratch/order-detail-field-parity/spec.md的Solution与Implementation Decisions说明普通只读坐标取消，地图及网格匹配保留。
- 该树verification.md及shared/delivery-source/readonly-details.ts记录已验证的兼容共同投影方案，链接仅HTTP(S)，URL-only显示点击查看文档，普通任务项目名称默认不新增管理导航。

## 本轮最小处理

DeliveryReadonlyFields、WorkInfoDetails及手机静态详情不显示经纬度。URL-only交底由本批三个renderer提供明确链接名，历史纯文本保留。PC和静态完整详情缺值显示—，明确无需施工/调试显示相应业务文本。手机可选资料空时隐藏，不补“待回填”占位或空物料区。

本轮采用当前组件与兼容投影落实已确认字段和导航规则，保留本批07服务等级提交和08销售筛选修复。DeliveryReadonlyFields的allowProjectNavigation默认false，PC的DeliveryFieldsPanel及服务商的ProviderAssignmentDetails显式启用，普通关联和本人入口使用纯文本项目名称。该P2已在本轮关闭，API授权保持各自原检查。

已批准共同模型明确包含合同名称。本轮从现有sourceContract.title添加可空contractName投影，供共同PC字段、关联、本人及静态首页使用。服务商页合同名称归入共用字段并移除重复行，旧响应缺该属性时兼容原data.contractName。该字段不引入手填或新的必填。

## 允许的展示差异

| 场景 | PC、服务商、关联和手机管理完整详情 | 本人及协助手机详情 |
| --- | --- | --- |
| 空可选资料或字段 | 保留标签，值为—或明确业务空态 | 隐藏空可选行 |
| 明确无需施工 | 施工要求保留，施工专用字段隐藏，包括残留历史值 | 相同适用性，施工要求保留 |
| 明确无需调试 | 调试要求保留，调试及协助专用字段隐藏，包括残留历史值 | 相同适用性，调试要求保留 |
| 来源未知 | 不按无需处理，适用字段保持可见 | 有值字段可见，继续隐藏空可选行 |
| 摘要已经展示工单号、项目、地址、计划开始 | 各入口按其已有摘要结构展示 | compact详情省略这四项，完整详情保留 |
| 空物料明细 | 完整详情保留空态 | 不显示空物料区 |

所有入口有值的共同字段、文件链接和正式编号保持一致。上述差异来自用户明确手机精简裁决，不登记为缺陷。

## 962b4aa字段显隐合入

本节按新合入的`.scratch/requirement-field-visibility/spec.md`及verification.md覆盖早期“无需时保留对应交底行”的展示预期。用户明确要求对应专用字段不出现，历史值保留。来源未知时保持适用，不自动推断为无需。要求依据、项目、子系统、物料、地址和联系人保留。无需合同验收时专用验收附件隐藏，独立任务评价继续沿原流程。

五个冲突按意图合入。静态详情保留安全URL、合同名、姓名与data字段标记，并增加要求过滤。关联页继续共同组件和普通人纯文本项目，三类服务商摘要按相同规则显隐。服务商详情保留兼容合同名称及显式项目导航，同时合入服务商整卡、专用角色和验收附件条件。PC保留显式项目导航与编辑原值，同时采用显隐结果。关联服务保持共同document的来源兜底、未知施工要求和节点状态文案。

DeliveryReadonlyFields与WorkInfoDetails自动合并部分已审阅，前者在base字段渲染前过滤，后者在compact和空可选过滤前判断适用性，符合新规则。原29场景保留，新增五组要求组合各六入口，覆盖残留角色、历史交底、未知来源、验收无需及资料不清空。

## 主树复跑

主树`.scratch/release-readiness-order/serve.cjs`构建当前真实组件和静态HTML，fixture-data.cjs使用当前真实服务投影。运行browser-check.mjs会比较默认同ID入口，并额外覆盖URL-only、空值、无需施工调试与新版编号/软件分类。所有普通详情均断言无坐标，同时断言内部投影113/23仍保留。

```powershell
node .scratch/release-readiness-order/verify-details.cjs
node .scratch/release-readiness-order/verify-status.cjs
node .scratch/release-readiness-order/serve.cjs
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-release-readiness/aiservice-src/.scratch/release-readiness-order/browser-check.mjs')"
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' nodejs -e "const task=await useTaskSpace('readiness-order-fields'); await task.finish({keep:[]})"
```

结果保存在同目录browser-results.json。真实手机和最新生产资源未由隔离验证代替。

## 本轮结果

主树31项真实服务投影断言、72项状态与节点组合、59组页面场景全部通过。页面验证使用实际DeliveryFieldsPanel、ProviderAssignmentDetails和ProjectAssociationPage，原29组保留并追加30组要求组合，覆盖显式导航、合同名称、正式编号、软件系统与类型、历史名称及来源码。URL-only六入口均显示可点击入口。空值与无需施工调试场景按上表验证手机精简差异。内部经纬度仍为113/23，但全部普通详情均无坐标行。

双端源码未改编辑坐标；本轮客户端类型、两个React组件Oxlint及三产品文件diff检查通过。新增施工客户评价状态已同步静态statusLabel，verify-status仍以最新共享函数为期望。未改测试期望来忽略状态分叉。

962b4aa合并后双端类型、冲突范围Oxlint和diff检查通过。新增分支原PC372项、手机588项和跨入口集成262项断言通过。集成夹具更新为真实document投影，计划开始/结束分别断言，共享时间格式参与校验，四组合、未知、完成态和不改原数据的检查保留。手机加载器识别共享format路径及人员显示边界，未知必填空值继续断言可见且为共同—标记。
