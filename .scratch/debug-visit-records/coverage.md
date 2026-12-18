# 实现核查与页面影响

核查基点：fetch成功，origin/sprint/default及线上release7719783690804939802均为9456e40e0235da076d167ee3d7adb654cf64e1df，finished，error_logs=[]。本次只读源码/CLI，无生产业务写入或推送。

| 需求 | 当前实现 | 本次缺口 |
| --- | --- | --- |
| 预约上门 | 已有确认保存及刷新回显 | 保持回归，不重复开发 |
| 出发时间 | 后端depart仍存在，页面无出发入口；仅工单级暂存departedAt | 恢复可见动作、定位与到访归属；兼容此前无出发记录 |
| 到场时间 | visits记坐标/时间/服务端地址，可更正到场时间 | 纳入统一四点及补卡审计 |
| 签退时间 | 先save，照片确认后temporary；visits.outAt/outFile | 签退定位、关联当次保存；取消和失败留存 |
| 回到驻点 | 工单级returnPunch，服务端要求receiptAt | 按到访记录每次回驻点，兼容历史唯一记录 |
| 补卡 | 仅correctArrival更正已有到场，不是完整漏打卡补录 | 四点漏卡补录及原始记录追溯 |
| 每次完成内容 | 每个命令已追加ticketExecRecord完整执行快照；state()只读最新；visits不含当次说明 | 利用真实快照构建历史，不把“数据库有记录”当用户可查询已完成 |
| 历次查看 | 历次执行记录仅到场/签退时间、照片 | 到访分组、每次保存内容/任务/附件、当时与当前区分 |
| 协助人工时 | 协助人已可读执行页但canEdit=false；只有指派/通知 | 专用本人填工时能力，不能开放整单canEdit |
| 正式人员现场确认 | 已有现场核查、设备调试、客户培训和回单 | 对齐现有任务并纳入当次快照 |
| 客户评价/模板 | 扫码页只有确认按钮；POST只有token，无评价/模板资料 | 评价与线下我方模板内容；无需验收分支与基线冲突继续needs-info |

## 页面与调用入口

| 页面/模块 | 入口证据 | 同步要求 |
| --- | --- | --- |
| H5我的工单任务 | client/src/delivery/legacy/pages/m/MyWorkPage.tsx → components/DebuggingExecutionPanel.tsx | 当次完成情况、到访/暂存历史、四点、补卡；协助人本人填工时 |
| H5旧工单详情 | client/src/delivery/legacy/pages/m/MTicketPage.tsx挂同一执行面板 | 同步组件、任务权限及跳转，不能遗漏旧入口 |
| PC工单详情调试轨迹 | client/src/delivery/legacy/pages/ticket-detail/TicketTimeline.tsx挂同一调试面板 | 只读查看每次内容/附件/四点/补卡/工时；衔接pc-execution-h5-alignment，不把派单搬回轨迹 |
| 调试审核 | client/src/delivery/DebuggingReviewPage.tsx，review-execution读取 | 审核可读历次资料、当前提交及退回前快照；不可写执行或他人工时 |
| 客户扫码 | client/src/delivery/legacy/pages/m/DebuggingAcceptancePage.tsx | 按验收要求显示评价/我方模板，不外泄内部工时和补卡原因 |
| H5客户评价节点 | DebuggingExecutionPanel二维码及提交状态 | 新客户表单提交结果同步完成态，固定码和退回重提保留 |
| 调试服务商/协助面板 | client/src/delivery/legacy/pages/m/components/DebuggingAssistPanel.tsx | 协助身份来自真实指派，不在指派人表单代填协助人工作量；保持同人每次触发通知 |
| 列表/我的工单卡片 | 任务路由与任务完成投影 | 工时填写能力可达；暂存不误标整单完成，普通列表不铺开大段历史 |
| 新建/普通详情编辑、施工/验收任务 | 仅需求/人员/独立任务 | 不增加四点或工时编辑字段；只回归既有分流/只读权限 |

## 数据与服务证据

- shared/delivery-source/debugging-execution.ts：strict schema，visits无当次完成说明；returnPunch仅单份；commands无工时、补卡、历史查询。
- server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts：persist每次事务追加快照；state只取最新；save替换累计draft；temporary清departedAt；return要求receiptAt；协助人可读不可编辑。
- server/modules/delivery/legacy/modules/ticket/debugging-execution.controller.ts：本人/manager/review-execution/customer读写入口分开；扩展时须一致授权，不能只新增前端按钮。
- shared/delivery-source/task-submit-validation.ts及任务进度投影：新记录不是新的正式完成依据，保持提交校验。

## 既有任务衔接

- debugging-global-checkout、debug-visit-align、debugging-mobile-journey：保留先保存再签退、取消继续、无需到场照片、固定二维码及再次定位；本次只新增明确差异。
- pc-execution-h5-alignment：共用执行展示正在并行开发，合并前核查最新提交，禁止整文件覆盖。
- 工单服务商字段与转派8票：只复用真实角色来源，不重复开发转派/通知。
- 施工跨天暂存专项：相同展示原则可复用，调试票不重复施工开发。
- data-flow-closure原13票：本次客户评价扩展作为其专项子范围，不宣称原四分支全部关闭。原22票责任起算不在工时功能范围。

未执行真实用户定位、补卡、工时提交、客户扫码、审核或生产业务写入。所列新增缺口均未开发。
