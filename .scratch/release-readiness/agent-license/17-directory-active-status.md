# 17 人员与网格启停枚举及历史兼容

Status: done
Execution: implemented-and-isolated-verified
Priority: P2

2026-12-16 按主会话增派实施。独立树 ais-readiness-license/aiservice-src 的本票增量建立在14、15票之后。未提交、推送、发布或执行生产业务同步。

## 确认的实际链路与消费者

DeliveryDirectoryService.person 用于全量同步、单独人员同步与当前登录身份刷新。原代码将非在岗写成inactive，查无身份及正式详情丢失时也写inactive并解除账号绑定。

全量sync和refreshGridReferences分别写入网格镜像，原代码将停用网格写inactive；refreshGridReferences把正式来源已经移除的Base网格也写inactive。

旧ArchiveService.mapStaffRow/mapGridRow只认识ACTIVE_STATUSES的active/disabled，因而把inactive回退active。listStaffs/listGrids的disabled筛选原来为单值等于，会漏掉旧inactive。对应候选接口原来就只匹配active。

施工/调试执行身份、调试转派、项目关联、网格归属及任务通知等实际消费者均以status等于active或不等于active进行正向有效性校验，未发现把“非inactive”当有效的反向判断。本票将inactive归一为disabled不会使无效身份或无效网格获得执行资格。

## 最终增量

- 六处同步失效写入统一使用disabled，包括非在岗人员、失效网格、来源移除网格及身份失效两分支。
- 在岗条件保持原规则，仅“在岗”可用且保留绑定，“休假”“停用”和空状态仍停用并解除绑定。
- 旧人员与网格列表把历史inactive读取为disabled，当前active/disabled保留。
- disabled及旧inactive筛选都使用IN(disabled,inactive)，计数和分页使用相同谓词。
- 候选继续仅status=active，没有放宽休假策略、网格有效范围或原有权限。

## 精确文件与补丁

仅修改以下两份既有源码的局部。

1. `server/modules/delivery/directory.service.ts`
2. `server/modules/delivery/legacy/modules/archive/archive.service.ts`

新增正式回归。

3. `tests/directory-active-status-compat.test.cjs`

补丁 `.scratch/release-readiness-license/directory-active-status-17.patch` 仅含17票增量，以14/15后快照生成，保留主树网格写保护。不要整文件覆盖。原14和15补丁保持原文件。

## 先红后绿及验证

实际源服务新增五项回归，原代码五项全红。具体复现为非在岗人员写inactive、被移除网格写inactive、失效身份写inactive、人员及网格旧inactive展示为active。

修复后五项全部通过。测试涵盖全量和单独同步、身份有无记录/详情、失效和移除网格、本地网格保护、历史读取、SQL筛选、计数、分页及有效候选。

验证命令及结果如下。

- `node --test tests/directory-active-status-compat.test.cjs tests/provider-admission-sync.test.cjs tests/archive-base-mirror-write.test.cjs tests/archive-base-mirror-actions.test.cjs`，18项通过。
- `node --test tests/grid-manager-scope.test.cjs tests/provider-grid-fallback.test.cjs`，12项通过。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json`，退出0。
- `node node_modules/oxlint/bin/oxlint server/modules/delivery/directory.service.ts server/modules/delivery/legacy/modules/archive/archive.service.ts tests/directory-active-status-compat.test.cjs --quiet`，退出0。
- `git diff --check`，通过。

服务与Drizzle SQL使用隔离数据验证，未执行生产同步或生产记录迁移。旧数据在读取和筛选时立即兼容，正常来源同步逐条写入合法新枚举。

## 本轮并行完成的只读结构审计

主集成 `.scratch/release-readiness/audits/catalog-latest.md` 已更新，脱敏schema证据为同目录catalog-base-schema-readonly.json。已有应用身份实际成功读回八类实体的72清单字段，以及子系统补查表，未写Base。新确认工单内子系统创建未接自动编号/软件系统新契约，详见报告LATEST-CATALOG-01，该缺口不由本票扩大修复。
