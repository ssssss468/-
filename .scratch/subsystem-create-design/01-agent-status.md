# 票01实现交付

2026-12-16。代码与创建界面已稳定，可复制进主集成树。未提交、未发布、未写正式记录。

## 接口及共享能力

- POST subsystem-management接收requestId、projectId、softwareSystem、softwareType、solution、note，返回requestId、number、record和reused。
- GET subsystem-management/options提供正式项目搜索分页及四类两级软件和六项单选方案。
- POST subsystem-management/history/reservations接收最多100个正式recordIds，返回numbers映射。历史工具通过线上API调用，避免误用开发库计数器。
- SubsystemNumberService.reserve/reserveMany使用dly_sys_param持久化编号及预留，Postgres事务级advisory锁保护全局流水，100条预留只一次事务。
- SubsystemCreateService先绑定持久化请求内容，再外部创建。Base client_token和编号都稳定，外部已写响应丢失时按编号重查恢复，同请求换内容409。
- BaseRepository.ensureOfficialSubsystemSchema为部署显式工具，子系统编号type1、软件系统type3四项，已匹配父会话真实字段结构。创建表单不会偷偷创建底表字段。
- 新档案业务系统名称内部同步系统生成编号，保持旧授权pro_name/expected.name保护，前台无名称输入，客户端额外name/parkcode被拒，历史名称不修改。

## 页面

SubsystemCreateDialog真实组件包含搜索项目、两级软件、方案单选选填、备注、保存和成功编号。未提交取消会清理输入，成功关闭后新开是新请求。400/401/403明确未创建时解锁输入并换requestId；未知/5xx保留原请求和输入且可重试核对，关闭重开仍保留待核对请求，避免盲目重复创建。

## 验证

- 双端TypeScript通过。
- Nest198文件编译通过。
- 21项创建、仓储窄写、目录和项目资源真实服务测试通过。
- 来源契约检查通过。
- 变更相关Oxlint及git diff --check通过。
- 实际DOM浏览器由主会话联合验证，当前不声称已完成生产创建。

测试重点覆盖持久化重启复用、并发同请求只建一次、同项目同软件多建、外部响应丢失恢复、同请求内容变更拒绝、字段白名单、真实单选schema、100条同事务预留及回读资料不一致拒绝。

可复用tests/subsystem-create-store.cjs提供隔离Base和Drizzle谓词数据库替身，供父会话真实CreateService/NumberService HTTP夹具使用。该store无网络调用，无生产写入。

## 文件

shared/subsystem-management.ts

server/modules/service-center/subsystem-number.service.ts
server/modules/service-center/subsystem-create.service.ts
server/modules/service-center/base.repository.ts
server/modules/service-center/project-resource-values.ts
server/modules/service-center/subsystem-catalog.service.ts
server/modules/service-center/service-center.module.ts
server/modules/delivery/legacy/modules/subsystem/subsystem.controller.ts

client/src/delivery/legacy/pages/subsystems/SubsystemCreateDialog.tsx
client/src/delivery/legacy/pages/subsystems/SubsystemsPage.tsx

scripts/check-subsystem-source.cjs
tests/subsystem-create-store.cjs
tests/subsystem-create.test.cjs
tests/subsystem-create-repository.test.cjs
tests/subsystem-catalog.test.cjs

## 主会话集成提醒

catalog的item.name保留旧名称语义，新增编号与软件系统字段、两项搜索，不改授权保护。SubsystemsPage本票仅挂载创建弹窗和搜索提示，父票03还需合入其编号列展示。历史异常不在此票批量处理。
