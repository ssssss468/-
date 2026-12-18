# 手机任务布局与共用面板核查

2026-12-16。本次按分工直接编辑共享工作树，仅修改 `client/src/delivery/legacy/pages/m/mobile.css`、`client/src/delivery/legacy/pages/m/MyWorkPage.tsx`，另写本记录。

## 页面使用关系与发现

- `MyWorkPage` 为手机本人任务列表、详情和评审预览入口，挂载交底、施工、调试、验收面板。原容器统一 `max-w-xl`，宽屏查看任务仍为窄列。
- `ConstructionExecutionPanel`、`DebuggingExecutionPanel`、`AcceptanceExecutionPanel` 同时由 PC 的 `ticket-detail/DeliveryExecutionPanels.tsx` 引用，PC 轨迹以只读方式复用。`ConstructionRolePanel`、`MTicketPage` 也有对应面板入口。
- `mobile.css` 由多个手机入口导入，已有规则限定 `.delivery-mobile`、`.delivery-dialog`，共享组件本身具备基础网格和收缩类。此次新增布局规则继续限定手机容器作用域。
- 本人任务筛选原来始终三列，窄屏下两个下拉与筛选按钮争用宽度，任务状态长占位文字尤其拥挤。
- 交底及验收附件行使用不换行 flex，附件包括长文件名、固定宽缩略图及全宽视频，移除按钮可能被挤压。上传输入此前未纳入手机控件宽度约束。
- 施工、调试操作 footer 已为 sticky，原先未在操作区内预留底部安全区。

## 实际修改

- 任务详情和评审详情使用 `max-w-4xl`，列表继续 `max-w-xl`。主容器设全宽、可收缩，标题栏允许换行。详情在宽屏获得更多空间，窄屏仍随可用宽度收缩。
- 640px 以下筛选采用两列下拉、下一行全宽筛选按钮。360px 以下改为单列。640px 起恢复原三列结构。
- 手机容器内 flex/grid 直接子项允许收缩，配合既有长文本断行。直接包含外链附件或视频附件的 flex 行允许换行，保留移除操作的位置。
- 文件输入设全宽、可收缩、高度自适应及至少 44px 高度。
- 手机 sticky footer 增加 `safe-area-inset-bottom` 内边距。
- 本次 diff 仅涉及 JSX 容器 className 和 CSS。查询、筛选语义、身份验证、流程鉴权、任务完成状态、未保存保护、客户评价与已清理字段均沿用当前源码。

## 已执行验证

- `git diff --check` 通过。共享树另有其他会话修改的 `ServiceCenterApp.tsx` 换行提示，本次没有编辑该文件。
- 使用现有 TypeScript `transpileModule` 检查 `MyWorkPage.tsx`，语法诊断错误数为 0。
- 使用现有 PostCSS 解析 `mobile.css` 成功。
- 人工复核两份源码差异，确认无业务载荷、接口、事件处理或状态判断变更。
- 全程仅终端与文件工具操作。

## 未覆盖与主会话联验事项

- 本次没有运行统一类型检查、lint 或浏览器验证，按分工由主会话联验。语法检查不等同类型或页面验收。
- 建议联验 320、359、360、390、640、1024px，覆盖筛选长占位、长文件名、图片及视频附件与移除按钮、施工和调试底部操作、详情返回及未保存确认。
- PC 原生详情轨迹位于 `.delivery-mobile` 之外，此次 CSS 不作用于该容器，需主会话在 PC 详情入口另行验证共用面板。
- Portal 中未带 `.delivery-dialog` 的签退、缺项及其他共享弹窗，不在本次样式修复覆盖范围，需合并其他负责文件后联验。
- 未进行真实手机安全区、软键盘、系统文件选择器、定位、上传或真实业务提交验收。
- 本次为已有页面的响应式增量修复，没有实施既有六票手机设计。没有提交、推送或发布。
