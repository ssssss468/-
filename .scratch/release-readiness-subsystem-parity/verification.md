# 18 工单内与全局子系统创建一致

Status: done
Execution: implemented-and-isolated-verified
Priority: P1

日期为2026-12-16，独立树为 C:/Users/AZP-G0568/.codex/worktrees/ais-readiness-subsystem-parity/aiservice-src，基线 de7a4c2，包含ea52049。未提交、推送或发布，未执行生产Base写入、发卡或权限申请。

## 最终实现

工单内创建使用 createSubsystemSchema 扩展revision，复用 SubsystemCreateService 和 SubsystemNumberService。新建自动编号、软件系统必选、软件类型联动、方案单选选填、同项目同软件允许多条、ParkCode及有效期留空，与全局正式创建一致。

工单路由仍为已有NeedLogin接口。服务先执行原authorizeGridTask、本人网格、preparationPermission、阶段、revision、工单当前正式项目及实际Base项目归属校验，再调用内部正式创建服务。未调用全局管理员接口，没有给任务办理人新增管理角色。任务选项只返回本单项目。

任务创建持久化请求及审计沿用原任务ledger，正式编号与外部创建由共享服务处理。重复、并发、服务重启及响应丢失恢复同一记录，一次任务审计。负责人变更后先核对当前任务权限，再使用原请求保存的创建身份恢复共享请求，防止actor变化导致重复建档。创建后只返回正式引用并选中，工单关联仍需明确保存，工单状态/revision不因创建推进。

前端工单入口复用同一个SubsystemCreateDialog，仅配置任务API与固定项目。字段、选项、联动、方案与校验使用同一表单。任务请求在发出前持久化至原sessionStorage键，未知结果锁定原内容，关闭重开恢复原UUID和资料。成功后清理暂存。

已打开的旧页面继续获得兼容的options响应字段，旧格式创建请求仅恢复已有明确结果。旧ledger没有recordId且已writeAttempted时保留待核实，避免用新模型或新UUID重复创建。明确未写入的旧请求返回400并允许切换新版表单。已知旧记录只读恢复，不在本票自动补历史编号或软件系统。

## 精确文件

修改五份已有文件。

1. client/src/delivery/GridAssociationCreate.tsx
2. client/src/delivery/legacy/pages/subsystems/SubsystemCreateDialog.tsx
3. server/modules/delivery/grid-association-create.service.ts
4. shared/grid-association-create.ts
5. tests/grid-association-create.test.cjs

新增两份正式回归。

6. tests/grid-subsystem-create-parity.test.cjs
7. tests/grid-subsystem-create-component.test.cjs

18-subsystem-create-parity.patch包含上述七个文件，基于de7a4c2。manifest.json列出既有及新增文件。未修改ProjectAssociationPage、project-association.service、09字段增量、全局正式创建/编号服务或共享软件模板规则。主会话后续合并其他显隐需求时，应应用补丁并保留并发变更。

## 先红后绿

新实际服务回归最初七项中六项失败，体现旧创建不接受最新共享模型、选项仍走旧路径及旧请求恢复缺失。实际组件两项均失败，旧组件只有名称/自由软件类型/多选必填方案。

最终37项任务创建、权限、恢复及实际组件回归通过。新增实际服务测试使用真实GridAssociationCreateService、SubsystemCreateService、SubsystemNumberService及Drizzle谓词，替换数据库和Base边界。包含非管理员本人、过期版本、跨网格、跨项目、未关联、实际执行及终态的明确状态码，原项目创建行为、字段漂移、写后403、审计失败、并发及角色交接恢复。

浏览器使用实际React、React Query、Radix与同一创建弹窗，经ego-browser DOM事件验证26项检查，见browser-verification.json。包括四类软件全部联动选项、切换系统清空旧类型并阻止缺项提交、方案空值、任务API请求体、先持久化、失败锁定、关闭重开、同UUID重试、正式引用选择、清理暂存及六项方案单选。

浏览器API响应为隔离夹具，正式数据库/文件与消息均未调用。已关闭测试TaskSpace和本机夹具服务。

## 验证命令

- node --test tests/grid-association-create.test.cjs tests/grid-subsystem-create-parity.test.cjs tests/grid-subsystem-create-component.test.cjs，37项通过。
- node --test tests/subsystem-create.test.cjs tests/subsystem-create-repository.test.cjs tests/subsystem-number-display.test.cjs tests/software-system-debug-template.test.cjs，30项通过。覆盖全局创建、正式窄写、编号、历史引用及四类模板/提交快照。
- node node_modules/@nestjs/cli/bin/nest.js build，205文件编译通过。
- node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json，通过。
- node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json，通过。
- 变更范围Oxlint，通过。
- node scripts/check-subsystem-source.cjs，通过。
- node node_modules/vite/bin/vite.js build --config vite.config.ts --outDir build/readiness-subsystem-client，通过，详见vite-build.log。
- git diff --check，通过。

前端构建保留现有大包、混用静态动态导入及插件耗时提示，无构建错误。

## 边界

旧不确定创建请求仍需核实真实记录后恢复，本票不会猜测外部是否已创建，也不会静默丢弃该请求。全局创建与工单任务继续按各自授权入口调用共享业务服务，生产真实新建和任务关联接力由最终上线验收单独记录。
