# 14 服务商准入镜像枚举及历史兼容

Status: done
Execution: implemented-and-isolated-verified
Priority: P2

2026-12-16 按主会话增派实施。基线为 4730e059020801d41fdc4e775bbab8ee29b3860e。本票未提交或发布，未执行生产同步或业务写入。

## 复现与原因

新增 `tests/provider-admission-sync.test.cjs` 后，原始代码三项全红。

1. 真实 DeliveryDirectoryService.ensure 的 Base→SQL 同步，把已准入写成 admitted、暂停合作写成 pending，未准入或暂停行写入非法启停枚举 inactive。
2. 真实 ArchiveService.listProviders 和 listProviderOptions 将 admitted 作为未知值回退 pending，因此正式“已准入”显示“待审核”。
3. 真实 SQL 谓词只对 disabled 等值过滤，存量 inactive 停用行遗漏。夹具中预期两条，实际仅一条。直接列表显示也会把非法 inactive 回退 active。

测试使用实际服务方法与 Drizzle PgDialect 生成的 SQL/参数，通过隔离内存数据库执行同步 upsert、条件、计数、分页。未连接生产数据库。

## 最终增量

- 新同步按正式 Base 配置中的三个实际选项映射。待准入→pending、已准入→approved、暂停合作→suspended。只有已准入为 active，其余写合法 disabled。
- 历史 admitted 在同一 mapProviderRow 中读取为 approved，覆盖列表、详情弹窗的数据对象及候选接口。
- 历史 inactive 读取为 disabled。disabled 和旧 inactive 查询均匹配两种 SQL 值，列表与计数使用相同条件。active 条件继续仅匹配 active，候选不会混入新旧停用行。
- 原有 suspended 和 eliminated 读回保留原含义。正式 Base 没有淘汰选项，本票未编造该来源映射。
- 当前 archive 没有单独 getProvider API，也没有 admissionStatus 准入过滤参数。旧服务商编辑/详情直接使用列表行，mapProviderRow 已覆盖。全仓未发现针对 serviceProvider.admissionStatus 的其他 SQL 等值过滤，因此无需新增准入筛选 API 或迁移脚本。

已同步成 pending 的旧暂停记录无法仅从该值识别真实暂停状态，下一次正常 Base 同步按正式来源修正。本票不按未知历史值猜测。

## 精确交付

两份已有源码的局部增量。

- `server/modules/delivery/directory.service.ts` 仅替换 provider 同步循环。
- `server/modules/delivery/legacy/modules/archive/archive.service.ts` 仅修改 mapProviderRow 的准入及启停读取，以及 listProviders 的启停谓词。

一份新增正式回归。

- `tests/provider-admission-sync.test.cjs`

独立补丁 `provider-admission.patch` 仅包含上述两份源码。主集成 archive 已有网格三写403保护与 ForbiddenException 导入，必须应用该局部补丁并保留现有保护，不能整文件覆盖。

## 验证

- `node --test tests/provider-admission-sync.test.cjs` 三项通过。覆盖同步、重复同步修正、旧新枚举、暂停/淘汰、候选、SQL过滤、总数、分页。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json` 退出0。
- `node node_modules/oxlint/bin/oxlint server/modules/delivery/directory.service.ts server/modules/delivery/legacy/modules/archive/archive.service.ts tests/provider-admission-sync.test.cjs --quiet` 退出0。
- `git diff --check` 通过。

## 旧服务商与人员编辑边界核查

已确认仍可修改 Base 镜像，建议主会话单列最小保护票。

- 旧 `/delivery/archives` 的 ProvidersSection 为所有行显示编辑与启停，StaffsSection 同样提供编辑和状态操作。
- `archive.controller.ts` 的 providers/:id、providers/:id/status、staffs/:id、staffs/:id/status 由管理员或交付管理员授权。
- `ArchiveService.updateProvider`、updateProviderStatus、updateStaff、updateStaffStatus 直接按 SQL id 更新，未检查 providerNo 或 staffNo 的 BASE- 前缀。
- DeliveryDirectoryService 每次同步覆盖这些镜像上的 name/status/admissionStatus 或人员 name/phone/staffType/platformUserId/providerId/department，导致旧入口修改与正式 Base 展示短暂分叉，下一次同步又被覆盖。

建议服务端只阻断 BASE- 镜像的四个既有修改方法，保留普通历史本地档案的原有权限。界面针对 BASE- 镜像展示正式档案入口并禁用编辑及启停。服务端更新条件需同时排除 BASE- 行以避免检查后来源发生变化，真实记录未找到与镜像受限需分别返回404/403。此为建议，本票未修改写权限，未修改人员功能或新增正式档案入口。
