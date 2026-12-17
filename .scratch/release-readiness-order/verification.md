# 上线核查07—11实施与验证

Status: ready-for-agent
Execution: ready-for-integration

独立树为C:/Users/AZP-G0568/.codex/worktrees/ais-readiness-order-fields/aiservice-src，基点4730e059020801d41fdc4e775bbab8ee29b3860e。未提交、推送、发布或写生产数据。产品补丁为product.patch，使用完整blob索引供主会话对最新ea52049三方集成。没有新增产品文件。

## 完成行为

- 07手机提交保留人工服务等级。初始化只接受SLA-A/B/C，重选合同重置到该合同合法默认值，异步合同返回不覆盖已选择值。实际H5函数POST经正常TicketFlowService.createDelivery，隔离保存后DeliveryFieldsService.get回读仍为用户选择。
- 08服务端分页前过滤来源salesName或平台ID对应人员姓名。保留旧salesUserId筛选、模糊匹配和通配符转义。
- 09关联待办与完成态保持原办理人/管理员鉴权，鉴权后取共同DeliveryFieldsService投影，页面复用DeliveryReadonlyFields。补齐创建时间、三类当前服务商、物料、子系统/ParkCode、清单及交底，使用交付节点状态字典。关联投影省略执行草稿、验收附件、ERP原始来源及勘察附件，共同显示字段和原响应兼容。
- 10本人及复用详情的协助派单补合同、销售姓名、物料与详情坐标。当前服务商使用共同详情名称，旧投影保留兼容。地址后紧随负责人，联系人与联系方式分开。空值、无子系统及无需调试使用对应文案，compact和历史记录保留。
- 11首页详情补标题、当前节点、物料及子系统正式/来源ParkCode。清单和交底支持安全HTTP(S)链接，历史纯文本可读，业务文本经过转义。时间格式与PC一致。施工待审核及调试进行中状态文案与共同交付函数对齐。
- 销售姓名优先ERP保存姓名，其次已同步人员姓名，再由现有AuthNPaasService平台目录按原ID查询。目录失败保持详情可读，现代投影各入口统一显示人员姓名暂不可用，旧客户端响应继续兼容原UserDisplay。

## 修改的产品文件

1. client/public/mobile-delivery-home.html
2. client/src/delivery/DeliveryReadonlyFields.tsx
3. client/src/delivery/ProjectAssociationPage.tsx
4. client/src/delivery/legacy/pages/m/components/WorkInfoDetails.tsx
5. server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts
6. server/modules/delivery/legacy/modules/ticket/mobile-work.info.ts
7. server/modules/delivery/legacy/modules/ticket/ticket-column-filters.ts
8. server/modules/delivery/project-association.service.ts
9. shared/delivery-source/delivery-fields.ts
10. shared/delivery-source/mobile-work-info.ts

MyWorkPage、MTicketPage、AcceptanceExecutionPanel未修改，正式主数据来源和业务写权限未修改，详情经纬度继续显示，早期网格关联及联系人职责保留。

## 红转绿证据

- verify-sla最初断言用户SLA-C时实际捕获SLA-A失败，修复后捕获与服务回读均SLA-C。增加默认值、空值、非法旧文本、合同重选及异步返回场景。
- verify-sales --baseline在实际PostgreSQL执行原SQL，仅返回both/platform-id，遗漏erp-name/contract-name，断言失败。修复后8项通过。
- verify-details --baseline原关联响应没有共同document，读取ticketId失败。修复后同ID投影、姓名来源、资料、负责人、授权拒绝及历史空值等22项通过。
- verify-status对全部现有状态与四种节点组合逐项比较，72组合通过，包含施工待审核和调试进行中。

## 可复跑命令

在独立树根目录运行以下命令。若新环境没有SQL夹具，先运行prepare-sql-fixture.cjs。PGlite 0.6.3只放本任务sql-fixture，不修改package.json或锁文件。

```powershell
node .scratch/release-readiness-order/prepare-sql-fixture.cjs
node .scratch/release-readiness-order/verify-sla.cjs
node .scratch/release-readiness-order/verify-sales.cjs
node .scratch/release-readiness-order/verify-details.cjs
node .scratch/release-readiness-order/verify-status.cjs
node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json
node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json
node scripts/check-subsystem-source.cjs
node scripts/check-needed-mobile-tasks.cjs
node scripts/check-mobile-work-candidates.cjs
git diff --check
```

双端类型、变更Oxlint与上列来源/既有本人任务候选回归均通过。check-needed-mobile-tasks输出9项分派及72项角色生命周期，check-mobile-work-candidates通过异常参数跳过与候选保留。

## 实际页面验证

serve.cjs使用当前真实服务生成的同ID资料并构建真实React组件，HTTP边界隔离，不连接生产或发送消息。端口5392。SDK仅人员/平台边界替换，实际组件、共享目录组件、状态函数、URL renderer、字段与资料组件参与运行。

```powershell
node .scratch/release-readiness-order/serve.cjs
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-readiness-order-fields/aiservice-src/.scratch/release-readiness-order/browser-check.mjs')"
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' nodejs -e "const task=await useTaskSpace('readiness-order-fields'); await task.finish({keep:[]})"
```

browser-results.json记录10组通过结果及各入口字段快照。PC、服务商、关联、本人、compact逐项比较共同字段、物料、链接与390宽度。关联失败不显示旧资料、重试读取新版本、403不暴露字段通过。手机首页真实列表点击、详情重开最新版本、资料链接与异常URL/文本注入防护通过。只使用页面DOM、evaluate及CDP模拟宽度，未操作系统鼠标、键盘或焦点。

## 集成注意及未验范围

父会话已通知最新远端ea52049和手机清理/子系统规范并发增量。必须使用product.patch三方增量集成，保留新版compact精简、手机入口与子系统软件分类规则。此树未修改子系统目录或主数据规则。

本轮验证为隔离服务、真实SQL引擎与真实组件浏览器验证。真实平台目录权限、不同账号实际收卡、真机系统选择器、现场定位、完整施工/调试/验收接力、生产资料回写和最新发布资源尚需主会话按总任务验证。本轮没有新建正式单或替用户办理真实资料。

## 新增验证文件

load-server.cjs、fixture-data.cjs、prepare-sql-fixture.cjs、verify-sla.cjs、verify-sales.cjs、verify-details.cjs、verify-status.cjs、serve.cjs、browser-check.mjs。生成证据包括fixture.json、browser-results.json、product.patch、changed-files.json。browser-build与sql-fixture为本地运行产物，无需作为产品代码合入。
