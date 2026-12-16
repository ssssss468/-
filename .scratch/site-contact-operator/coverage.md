# 页面与数据影响核查

日期为2026-12-16，范围为交付工单。静态核查，不代表功能已开发或实测。

## 核查基点

- 已fetch远端，独立树基于origin/main的92f4826。
- 当前核查到最新finished release为7719831044699032579，commit为a3ecdf89075fe7fb12a09e0a704902f69a78ca6b，error_logs为空。
- 该线上commit与独立树HEAD没有内容差异。
- 本地追踪器约定取自工作区主仓库的docs/agents/issue-tracker.md和triage-labels.md。远端工作树未携带这些文件，未将缺失误判为未配置。
- Desktop挂载返回“Choose a registered linked Git worktree”，Git独立树已建立，路径为C:/Users/AZP-G0568/.codex/worktrees/ais-site-contact-spec/aiservice-src。

## 页面清单

| 页面或入口 | 已发现现状与需改内容 | 代码定位 |
| --- | --- | --- |
| PC新建交付工单 | 联系人两项旧称，运营方必填输入。联系人改名，运营方移出建单录入 | client/src/delivery/legacy/pages/tickets/DeliveryCreateDialog.tsx |
| H5创建 | 两项旧称及占位，运营方必填，脚本校验和请求仍写入该值。字段、校验、提交体需一起调整 | client/public/mobile-delivery-home.html |
| H5创建后的查看详情浮层 | 独立详情字段列表仍有三项旧口径 | 同上，render详情字段列表 |
| PC交付列表编辑与详情资料编辑 | 共用编辑面板运营方必填，联系人旧称。调整填写职责与旧值保存保护 | client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx及tickets/TicketEditDialog.tsx |
| PC查看详情与服务商确认“查看工单” | 共用只读组件的联系人旧称，运营方应展示调试填写后的同一值 | client/src/delivery/DeliveryReadonlyFields.tsx及ProviderAssignmentDetails.tsx |
| 项目关联 | 联系人及电话合并显示，标签旧称，运营方同源只读 | client/src/delivery/ProjectAssociationPage.tsx |
| H5本人任务详情与任务内展开详情 | 共用WorkInfoDetails旧称，读取mobile-work.info的operatorInfo | client/src/delivery/legacy/pages/m/components/WorkInfoDetails.tsx及MyWorkPage.tsx |
| 协助调试群派单填写页 | 复用WorkInfoDetails，也会受到名称与回显变化影响 | client/src/delivery/DebuggingAssistAssignmentPage.tsx |
| H5调试执行与旧移动详情的调试面板 | 目前没有operatorInfo编辑入口，需新增授权填写、保存与重开回显 | client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel.tsx及MTicketPage.tsx |
| PC执行轨迹、调试审核页 | 复用调试执行面板，需确保只读上下文不出现可提交编辑入口 | client/src/delivery/legacy/pages/ticket-detail/DeliveryExecutionPanels.tsx及DebuggingReviewPage.tsx |

## 后台和数据链路

| 位置 | 核查结论 |
| --- | --- |
| shared/delivery-source/delivery-fields.ts | manualDeliveryCreateSchema要求运营方非空，editableDeliveryFieldValuesSchema同样强制非空，不能只删页面输入 |
| shared/delivery-source/delivery-field-catalog.ts | 仍登记创建与资料编辑必填，应改为调试填写职责 |
| server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts | missing()把运营方列为缺项；save()受普通编辑必填约束且传整份values，需防止陈旧编辑覆盖调试填报 |
| server/modules/delivery/legacy/modules/ticket/delivery-change-log.ts | 新操作日志联系人名称需更新，既有历史日志保留 |
| server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts | 普通调试get()返回裁剪后的values，不含operatorInfo。当前canEdit与具体动作另有节点校验，应新增明确任务字段读取/保存路径并保持服务端权限 |
| server/modules/delivery/legacy/modules/ticket/mobile-work.info.ts | 已从工单operatorInfo读取，可沿用同源投影 |
| server/modules/delivery/project-association.service.ts | 已返回工单operatorInfo和联系人，无需变更项目主档 |
| shared/delivery-source/debugging-execution.ts | 当前调试草稿是通用values/files，与工单运营方不是同一当前值，不能只在草稿加控件造成双份来源 |
| server/modules/delivery/legacy/modules/ticket/review-scenes.service.ts | 有评审假数据，后续调整夹具并保留显式演示范围，不能以其通过代替真实角色验收 |

## 飞书卡片与边界

已检索交付通知、服务商确认与项目关联相关服务，未发现直接拼接上述三项字段显示名的现行通知卡文案。卡片落地的工单页面需要同步，本次不增加自动发卡规则。正式开发时应再次核对最新分支。

通用勘察/售后联系人、项目档案运营/使用方和联系人、服务中心“历史车场联系人线索”来源说明、产品专有车场调试说明均不属于本次交付字段更名范围。

## 待确认项

1. 截图简称按“现场联系人联系方式”统一，运营方显示名继续“运营方/管理方”。
2. 普通管理编辑中运营方只读，调试任务负责填写，不额外增加管理代填权限。
3. 当前按填写责任调整，不新增调试完成必填门槛。若要求调试正式提交前必填，应明确后一规则再补验收。
4. 拆分和验收方式见drafts。确认后才建立正式issues并发布ready-for-agent。
