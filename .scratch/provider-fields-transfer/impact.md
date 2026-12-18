# 影响与源码核查

核查日期为2026-12-16。

线上最近finished release为7719762543397162252，commit为8f5d7b989d9c319a9de7864392ecbc381c525655。远端sprint/default为6c8ff75f8a1c15dfeba604cf668a7b9d5efb4799。本规格独立工作树基于该远端。此后开发必须重新fetch及查release。

## 页面与操作影响

| 页面或展示面 | 当前源码事实 | 一并处理的要求 | 对应票 |
|---|---|---|---|
| PC交付新建 | 统一values默认包含三个角色空值，界面无这三个选人控件；共享校验仅显式拒绝constructionStaffId | 不新增三个字段，公共创建统一阻止三个非空角色值 | 01 |
| H5交付新建及其静态页面 | 通过独立静态建单页面提交，既有注释说明施工清单创建后回填 | 与PC规则同步，核对实际请求及隐藏默认值 | 01 |
| PC工单信息基本信息 | DeliveryFieldsPanel未显示三个服务商；已有施工清单和交底回写展示 | 增加三个当前值及适用状态，角色旁按钮承接后续任务 | 02—05 |
| PC普通详情编辑 | 当前共享完整values保存，服务端阻止直接改主调试和施工人员，协助字段参与普通保存的保护需补齐 | 普通编辑不得另开人员修改口或覆盖最新回填 | 01、02、06 |
| 工单轨迹与进度 | 另一个工作树正在把派单面板迁详情、执行面板与H5统一；改动尚未提交 | 复用在途成果，字段办理归工单信息，轨迹保留执行，不重复做整页迁移 | 02、06 |
| 顶部通用派单／转派按钮及弹窗 | TicketActionBar排除施工节点，通用当前处理人不等于三个角色 | 防止绕过角色专用操作，交付角色入口与新字段操作一致，售后功能不改 | 03、04、06 |
| 首次服务商确认页 | 企业与实际联系人两级选择，complete回写constructionStaffId/debugStaffId等并通知；原群成员资格仍有效 | 首次确认回写详情，完成态与后续当前值一致，保护清单、交底和权限 | 02、06 |
| 调试内部／外部转派页 | 独立调试转派服务已实现新人员校验、施工组外部待办、版本与通知 | 从详情字段旁复用，外部填写后回写，旧待办不能覆盖新角色 | 04、06 |
| 调试派单与协助面板 | 目前显示调试人、协助人及独立下拉/转派按钮，PC/H5复用 | 复用同一领域操作并与详情新字段同步，避免旧面板保存覆盖 | 04—06 |
| 临时协助通知页 | 已有每次有效确认均通知、独立assist任务记录和同人发送 | 保留链接，复用同一提交与状态反馈，和字段旁动作回写相同记录 | 05、06 |
| H5我的工单及整单详情 | MobileWorkInfo和WorkInfoDetails只有constructionStaffName/debugStaffName，缺assistDebugStaffName | 补第三字段、跨端回读、当前角色任务与失权后缓存清理 | 02、06 |
| 项目关联查看整单与服务商确认查看工单 | 当前整单文档传递人员标识但展示面不统一 | 同一当前字段口径，不在创建阶段要求用户填写 | 02、06 |
| 飞书任务卡／旧卡落地页 | 调试／协助有独立通知，施工角色转派不能直接复用初次回填的状态重置 | 新角色正确收卡，旧卡按当前权限，明确待发送／失败／已发送 | 03—06 |
| 审核整单只读页及操作日志 | 审核页读取执行面板，历史记录含原操作者；当前与历史不可混写 | 当前人员同步，历史保留，不从审核页放宽转派权限 | 02、06、08 |
| 施工预约页，PC及H5 | AppointmentStep接收next/onNext并在已保存后渲染底部按钮 | 删除“下一步：签到”，保留预约和顶部节点 | 07 |
| 调试预约页，PC及H5 | 同一AppointmentStep，底部文案曾为下一步现场签到／现场核查 | 共用组件同步删除，保留签到及核查真实功能 | 07 |
| 其他前往签到／缺项补填／正式提交 | 属于校验纠正或实际办理，不是本次截图预约底部下一步 | 保留，不扩大删除范围 | 07、08 |
| 页面字段流转说明、演示原型 | 截图地址指向本地派生原型，HTML不作为新需求来源 | 更新派生说明并核对截图原型，标明未发布和验收阶段 | 08 |
| 工单列表 | 现有处理人展示与筛选，未要求新增三列 | 不自行新增列，核对变更后任务归属和已有处理人语义 | 06、08 |
| ERP、软件授权与结算 | 不承担本轮三角色指派结果写入 | 不受影响，不更改 | 不适用 |

## 关键取证位置

- `shared/delivery-source/delivery-fields.ts`定义constructionStaffId、debugStaffId、assistDebugStaffId，公共manualDeliveryCreateSchema当前仅对constructionStaffId有显式非空禁止。
- `server/modules/delivery/legacy/modules/ticket/ticket-flow.service.ts`公共createDelivery调用上述共享校验。公共创建与内部评审record模式应分清。
- `server/modules/delivery/provider-assignment.service.ts`首次确认维护施工／调试人及清单、交底，需保留目标群成员提交校验。
- `server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts`普通保存保护施工／主调试人；receiveConstructionDispatchResult限制可回填状态并设置pending_construction，不能直接用它重置进行中的施工。
- `server/modules/delivery/legacy/modules/ticket/debugging-transfer.service.ts`现有调试内部／外部转派与权限为复用起点。
- `server/modules/delivery/legacy/modules/ticket/debugging-execution.service.ts`assist与`server/modules/delivery/debug-task-notification.service.ts`已有逐次独立协助通知。
- `client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx`是截图中的PC基本信息来源。
- `shared/delivery-source/mobile-work-info.ts`、`server/modules/delivery/legacy/modules/ticket/mobile-work.controller.ts`、评审场景服务及`client/src/delivery/legacy/pages/m/components/WorkInfoDetails.tsx`需贯通第三字段。
- `client/src/delivery/legacy/pages/ticket-detail/AppointmentStep.tsx`为预约按钮源，施工与调试执行面板共用。

## 在途工作与去重

`C:/Users/AZP-G0568/.codex/worktrees/ais-pc-execution-integration/aiservice-src`当前存在未提交的PC详情派单迁移、轨迹共用H5执行编排、旧快照删除及验证脚本。总基线v3.53已登记，不能将未提交工作当作已发布功能，也不能覆盖其文件。

该工作树`.scratch/pc-execution-h5-alignment/`当前只有验证脚本，没有spec.md或正式编号票。上述事实已实际读取核对。本轮规格独立落盘并作为其后续业务增量索引，不修改原父任务或原工作树。

## 本轮边界

仅新增规格、影响矩阵、决策、验收表和任务票。未改业务代码、未运行生产写入、未推送消息、未发布应用。源码核查不能替代真实跨端／角色验收。

## 权限实现起点

首次施工服务商确认当前要求目标服务商确认群的实际成员，管理员只读资格不等于群成员提交资格。施工字段的新操作以现有施工派单授权为起点实现独立能力判断，不能沿用通用转派对施工的整体隐藏后留下不可用按钮，也不能给所有详情查看人开放。

调试转派已有服务端资格，管理角色、符合条件的施工承接人或内部主调试人依现有阶段规则办理。协助沿用用户已确认的可查看本工单执行页者可指派规则，同时保留实际工单访问和人员资格检查。候选与按钮状态由服务端判断，前端角色标签不替代鉴权。

具体新增施工命令及群成员能力接口由03实现，属于本次新增入口的必要开发，不算现有源码已经支持。没有新增岗位、任意扩大管理员权限或放开终态转派的用户决定。
