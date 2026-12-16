# 现状、影响与执行边界

Status: ready-for-agent
Execution: released-isolated-verified-production-readonly-verified

## 取证基点

- 2026-12-16重新fetch：origin/sprint/default = 48cb94f。
- 查询最新finished：release7719856740485991692，commit3b0e6291060c99ec43366a7b624e04b60ec694d8，error_logs=[]；该提交为本树祖先，后续差异为验证/文档记录，未据此假称新规则在线。
- 独立detached worktree：C:/Users/AZP-G0568/.codex/worktrees/ais-grid-association-on-create/aiservice-src。
- 主仓库存在其他会话未提交文件，未改动。

## 已核实的代码差距

| 现状 | 证据入口 | 本次要求 |
| --- | --- | --- |
| 正式建单已经匹配服务地址网格员，保存pending_project | server/modules/delivery/legacy/modules/ticket/ticket-flow.service.ts | 利用正式网格身份直发关联待办，不能笼统写成建单完全没有触发 |
| 关联queue使用全局配置办理人或群，默认卡片仅关联项目 | server/modules/delivery/project-association.service.ts | 适用新任务收件人改本单网格员，合并提供项目/子系统办理路径 |
| projects只按演示范围/名称搜索，complete复核对象存在但未执行本人网格过滤 | 同上projects/complete | 列表、建议、详情、创建、保存全链路同一权限 |
| 项目关联完成即改变主节点并将关联任务标complete | 同上complete/voidIfDoomed | 子系统未完成时继续可办，避免被pending_project存活判断作废 |
| 子系统编辑限制currentNode为debugging且校验主调试人 | server/modules/delivery/legacy/modules/ticket/subsystem-association.service.ts | 本单网格员在施工前/期间准备关联，不绕过执行门禁 |
| 施工派单提交仍验证调试服务商、人员及调试资料 | server/modules/delivery/provider-assignment.service.ts；client/src/delivery/ProviderAssignmentPage.tsx | 删除该入口填写/校验及写入，不清空已有值 |
| 正式子系统目录与项目子系统页只读 | docs/subsystem-catalog.md；server/modules/service-center/subsystem-catalog.service.ts | 本次任务内新建获授权，全局目录仍只读 |
| PC已有项目建档及地址/网格校验 | server/modules/service-center/project-setup.service.ts | 复用正式表单和数据，收口本单网格权限 |

未对生产业务写入、未通知真实人员；本次为代码及发布记录核查，不是生产操作验收。

## 页面与外部系统影响

| 页面/边界 | 变更与回归 |
| --- | --- |
| PC交付建单、H5正式建单 | 同一触发规则、网格员取值、落库与通知结果 |
| 网格员关联卡/关联页/完成卡 | 个人身份、最上方服务地址、整单查看、两类关联、完成事实 |
| 项目搜索/地址建议/项目新建 | 本人网格、单/多/零匹配、正式Base写入与失败恢复 |
| 子系统选择/任务内新建 | 正式Base、本项目范围、ParkCode逐项显示、无编码空态 |
| 施工派单PC/手机及完成态 | 移除调试填写；施工角色、清单、施工交底不变 |
| PC详情、服务商查看工单、项目关联整单信息、H5详情及PC轨迹 | 关联结果与编码同源、保留历史调试资料、保存后刷新 |
| H5本人列表、执行任务、审核/退回、旧卡片 | 准备与执行区分，历史及跨角色权限 |
| 独立调试转派/协助调试两段通知 | 既有逻辑保留，不被派单空值覆盖 |
| 正式项目/子系统Base、CRM网格与SQL人员镜像 | 来源标识映射、真实字段/必填/读写权限、身份绑定、部分成功 |
| 飞书应用通知 | 真实网格员user身份、可靠队列、幂等、失败原因与重试 |
| 审批/正式ParkCode回填/待调试投影 | 保留当前门禁，关联提前不直接放行 |

## 复用和避免重复

- 已有subsystem-association第05票包含正式新建的旧未决范围。本次明确角色为本单网格员、限定任务入口；第04票数量回写仍不在范围。只引用旧票，不关闭或改写旧父任务。
- provider-grid-fallback旧票是施工派单后调试通知兜底，与本次建单即发项目/子系统关联不同；不得拿旧票已实现代替本次验收。
- H5列表同源、正式ParkCode审批回填、施工审核结果编辑均为已上线能力，仅做回归不重复开发。
- 新建字段及外部写权限是实施时必须查证的技术条件；不得把旧表只读状态误作本次用户未授权，也不得凭空填字段绕过。

## 状态与任务依赖

01施工派单收口、02建单个人通知、03项目范围与建议均可独立开始；04正式项目新建依赖03；05早期子系统关联回填依赖02、03；06正式子系统新建依赖05；07完整联验依赖01—06。每票Execution单独登记，ready-for-agent不代表已完成。

用户随后明确派单，三组开发和主会话集成已完成，另经独立审查修复1项P1/2项P2；详见dispatch、review与verification。生产验收与发布另记，在线基线未同步。发布前发现主线新增调试准备及外部调试交底，正在合入复验，不使用旧文件覆盖。
