# Worker 01 · PC 交付地图选址

状态：代码及服务端隔离验证完成，待主会话 React 集成验收，2026-12-15；仅修改本物理 worktree，不提交、合并、推送或发布。

## 共享契约

- 创建请求顶层 `addressSource?: 'map' | 'text'`；保存请求顶层同名可选属性。缺省按 text 兼容旧客户端；非法来源拒绝。
- 不持久化来源，不改变 delivery values shape。地图结果沿用 `maps/reverse` 的 `PickedLocation`：longitude/latitude/province/city/district/town/serviceAddress。
- map 来源服务端再次逆解析坐标，严格核验行政区、镇街及可信规范地址，保留所选坐标；来源声明不构成可信证明。text 沿用正向精度、行政区和坐标一致性规则。历史编辑地址字段未变化时不重新解析。
- 保留 `DeliveryLocationPicker.loadMap` 导出，签到消费者不改。
- 地图确认取消旧防抖并使在途识别失效，完整回填后刷新负责人。编辑只预览匹配结果，提交原 projectManagerStaffId，由服务端重新匹配；不改施工/调试/验收任务。

## 实施影响

- PC DeliveryCreateDialog、共用 DeliveryFieldsPanel（列表/详情入口）以及 DeliveryLocationPicker。
- shared/delivery-source/delivery-fields.ts 请求契约、创建和保存 DTO。
- amap-geocode.ts 共享逆解析/校验；maps/reverse 复用；ticket-flow.createDelivery 与 delivery-fields.save 共用校验。
- 增加真实函数/服务行为测试；执行 client/server typecheck、lint、签到兼容检查。H5 和 TicketInfoEditor 由其他 worker 负责，不触碰。
- 文档、总基线、外部 HTML 与线上副本由主会话集成，本文附可合入的待发布交互说明和验证证据，避免并行改写共享文档。

## 基点与限制

- HEAD：9d24acc；工作树初始干净，已有 node_modules junction，不安装依赖。
- 已读规格、影响盘点、票01、工作区/仓库 AGENTS、总基线及自验清单。
- `git fetch origin` 失败：Git 凭证助手依赖的 lark-cli 不在终端 PATH，无法获取凭据。本会话无法重新核验远端及 finished release；规格记录线上 276ee4d / release 7719524371446696891，属于此前证据，不能当作当前核验。
- 禁止系统鼠标/焦点/键盘自动化，无生产写入、发卡或消息。

2026-12-15 主会话随后反馈：最后 fetch=9d24acc，线上 finished release=7719524371446696891 @276ee4d；已通过生产 map-config/search/reverse 只读核验。此为主会话提供的证据，本 worker 未独立访问生产，主会话集成前将再核验。

## 已实现行为

- PC 新建地址输入框和编辑面板地址输入框右侧增加非提交型“地图选址”。编辑面板仍由列表 `TicketEditDialog` 与详情 `TicketDetailPage` 共用。
- 初始地址用于搜索词，合法已有坐标用于地图中心；不自动申请设备定位。保留搜索候选、点击、拖动、主动当前位置、确认和取消；补充行政区预览、定位回调超时兜底、逆解析/加载错误后的重试。
- 打开地图后固定初始坐标，避免背景自动识别响应重建地图覆盖候选。地图确认清理防抖、递增识别序号，单次回填整组地址；再次手改切回 text 并清空行政区坐标及有效结果。取消地图只关闭候选。
- 新建按最终四级行政区重新查询网格，编辑展示新匹配预览但保持原 `projectManagerStaffId`。保存通过现有 `PUT .../fields`，来源只在请求顶层。
- 新建与编辑调用同一 `validateServiceAddress`。map 只逆解析，逐项核验省市区、镇街与规范地址；不以正向中心覆盖所选坐标。town 允许为空，按现有区级兜底；逆解析有 town 时拒绝伪造。text 保留原精度、行政区包含容错和 ±0.01° 坐标一致性规则。
- 编辑检测 serviceAddress/province/city/district/town/longitude/latitude 任一变化；仅经度或纬度变化也会完整校验、重新匹配负责人及 gridId。地址未变化的历史工单不调用地址解析。来源非法始终拒绝。
- 地址变更保存不排调试通知，防止网格负责人变化被误当成改派；施工/调试人员和验收附件仍受原写保护。原 DTO 角色入口、revision CAS、业务字段 schema 保留。

## 修改文件

1. `client/src/delivery/legacy/pages/tickets/DeliveryCreateDialog.tsx`
2. `client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx`
3. `client/src/delivery/legacy/pages/ticket-detail/DeliveryLocationPicker.tsx`（Props / PickedLocation / loadMap 导出兼容）
4. `shared/delivery-source/delivery-fields.ts`
5. `server/modules/delivery/legacy/modules/ticket/amap-geocode.ts`
6. `server/modules/delivery/legacy/modules/ticket/delivery-map.controller.ts`
7. `server/modules/delivery/legacy/modules/ticket/ticket-flow.service.ts`
8. `server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts`
9. `server/modules/delivery/legacy/modules/ticket/ticket.dto.ts`
10. `server/modules/delivery/legacy/modules/ticket/delivery-fields.dto.ts`
11. `scripts/check-service-address-map.cjs`
12. 本文

## 验证与证据边界

以下命令均在本 worktree 运行。终端无 npm 命令，类型检查直接运行 package.json 中相同入口；未安装依赖。

| 命令 | 结果 |
|---|---|
| `node scripts/check-service-address-map.cjs` | PASS；执行真实 reverse/createDelivery/save/DTO/schema/日志函数，高德 fetch 与数据库写入/读取边界为隔离替身 |
| `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json` | PASS，退出码0 |
| `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json` | PASS，退出码0 |
| `node node_modules/oxlint/bin/oxlint . --quiet` | PASS，退出码0 |
| `node scripts/check-amap-checkin.cjs` | PASS，原签到共享加载器消费者的回归脚本 |
| `git diff --check` | PASS；仅 Git 的 LF→CRLF 工作区提示，无空白错误 |

专项测试覆盖：map 不正向编码；所选小数坐标落写不变；跨区、伪造镇街/规范地址、非法坐标/来源拒绝；直辖市 city 数组归一；缺省市区/规范地址、网络及供应商错误；缺 town 仍可通过；经度、纬度、地址文本或 town 单项变化触发全校验；新建和编辑规则一致；历史缺坐标地址原样保存其他字段；无网格拒绝；负责人服务端重匹配、gridId 回写；手工修改负责人拒绝；原施工/调试人员及验收文件保持；地址编辑不排改派通知；revision 冲突不写日志；来源不持久化且 values 严格禁止该键。

本 worker 未执行真实 React/浏览器交互、真实数据库或真实高德请求，不能将隔离函数测试写为完整端到端验收。用户已明确主会话在 spec worktree 合入后使用真实 React 夹具验证竞态、取消、表单提交/PUT保存及读回；本 worker 不重复搭建浏览器全栈。已读取 ego skill 并运行 `ego-browser skill`，未创建浏览器任务或操作输入设备。

## 主会话集成与文档待办

- React 夹具须分别验证列表编辑与详情编辑入口，特别是旧 geocode 后到、地图确认后再手改、地图/整单取消、保存失败保留值、无网格和重复开关。
- 下游仍读取既有 serviceAddress 与 deliveryFields：PC TicketInfoCards、H5 WorkInfoDetails/TicketInfoCard、ProviderAssignmentDetails、ProjectAssociationPage 及 H5 完成/详情；本次不改变展示契约，集成时按规格逐面读回。
- 按分工合入 H5 与通用编辑；两边沿用相同 PickedLocation 和顶层 addressSource 契约。
- 总基线、仓库研发交接、外部页面字段与流转说明及线上副本由主会话统一增量更新，标明“待发布”与实际发布后证据。本文提供的交互与验证记录可直接作为更新素材，未冒称上线。
- 未提交、合并、推送、发布、发送消息或修改生产。新增脚本与本文为未跟踪文件，主会话收集差异时需一并读取，不能只取 `git diff`。
