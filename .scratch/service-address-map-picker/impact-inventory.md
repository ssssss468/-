# 服务地址地图选址 · 代码影响盘点

Status: ready-for-agent

本文件为代码定位附录；规格和任务正文不绑定具体路径。盘点基点：origin/sprint/default 9d24acc；线上 276ee4d。

| 展示面/能力 | 当前入口或实现 | 变更/验收 |
|---|---|---|
| PC 交付新建 | client/src/delivery/legacy/pages/tickets/DeliveryCreateDialog.tsx | 地址旁加按钮；选点整组回填、终止旧识别、重新匹配、创建 |
| PC 交付列表编辑、详情编辑 | client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx | 共用面板加按钮；历史数据初始化、负责人预览与服务端保存 |
| 既有高德选址 | client/src/delivery/legacy/pages/ticket-detail/DeliveryLocationPicker.tsx | 复用搜索、当前位置、点击、拖动、确认/取消、SDK 重试；核对候选行政区及竞态 |
| 地图 SDK 共享消费者 | client/src/delivery/legacy/pages/ticket-detail/amap-checkin.ts | 当前引用选址组件导出的 loadMap；重构必须保留兼容，签到不跟随改造 |
| H5 创建 | client/public/mobile-delivery-home.html | 独立原生脚本；接 SDK/config/search/reverse、移动窗口、来源和回填，不能直接导入 React |
| 勘察/售后编辑 | client/src/delivery/legacy/pages/ticket-detail/TicketInfoEditor.tsx | 增按钮，现有保存只含地址与省市区，坐标不持久化 |
| 工单类型分流 | client/src/delivery/legacy/pages/ticket-detail/TicketDetailPage.tsx | delivery 用交付面板；其余用通用信息编辑器，核对各入口 |
| 地图 API | server/modules/delivery/legacy/modules/ticket/delivery-map.controller.ts | 已有 search/reverse/geocode，核对鉴权、行政区归一、合法坐标、失败信息 |
| 建单地址校验 | server/modules/delivery/legacy/modules/ticket/ticket-flow.service.ts | createDelivery 当前正向编码后比较行政区与坐标；需兼容地图来源，避免拒绝合法选点 |
| 交付保存与负责人 | server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts | save 当前按行政区变化重新匹配负责人；源码与基线对编辑地址一致性校验的描述须重新核对，统一新建/编辑契约 |
| 网格匹配 | server/modules/delivery/legacy/modules/ticket/grid-manager.ts | 复用四级匹配与区级兜底，核验最终区域，不改 CRM 人员来源 |
| 通用信息保存 | ticket-flow.service.ts 的 updateInfo、ticket.dto.ts 的 UpdateTicketInfoDto、shared/delivery-source/api.interface.ts 的 UpdateTicketInfoRequest | 勘察/售后现有白名单无经纬度、无镇街，优先保持持久化契约，必要时仅扩可选核验元数据 |
| 只读展示 | TicketInfoCards、H5 WorkInfoDetails/TicketInfoCard、ProviderAssignmentDetails、ProjectAssociationPage、H5 完成态/详情浮层 | 回归最终服务地址；不授予选址编辑权限，不更改静态旧消息 |
| 地址筛选 | MyWorkPage | 搜索条件，不是地址录入，不加选址按钮 |
| 项目/客户档案地址 | 项目及档案表单 | 非工单服务地址，不因名称类似连带改造 |
| 自动核验先例 | .scratch/delivery-service-address 既有三票与接口脚本；scripts/check-amap-checkin.cjs | 沿用真实表单/接口和地图受控响应方法；检查签到 SDK 兼容 |
| 文档 | 总基线§2.2/字段与影响矩阵/维护记录、研发交接、外部页面字段与流转说明 | 实现与发布阶段更新；保留历史记录，区分未发布与已上线 |

## 协作与证据边界

- 主工作目录有他人未跟踪资料，本次未修改；已创建独立 worktree。
- 本地跟踪器定义来自主目录 docs/agents，当前尚未被 Git 跟踪；本功能沿用其中 spec.md 和逐票 issues 文件约定。
- 远端未发现 GLOSSARY.md 或 docs/adr，因此使用总基线与现有领域文档中的术语。
- 最新 finished release 已通过 CLI 只读核验。未调用生产写接口，未发消息，未操作系统鼠标。
- Desktop attach_worktree 返回“Choose a registered linked Git worktree.”，未成功关联；物理路径为 C:/Users/AZP-G0568/.codex/worktrees/ais-address-map-spec/aiservice-src。
- 待用户确认后才发布编号任务；开发开始前须检查并行服务地址任务、再次 fetch、核验 release 并写入各执行 worktree 的影响清单。
