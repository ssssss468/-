# 授权列表筛选与请求顺序修复

日期为 2026-12-16。独立树为 `C:/Users/AZP-G0568/.codex/worktrees/ais-readiness-license/aiservice-src`，基线为 `4730e059020801d41fdc4e775bbab8ee29b3860e`。本批处理正式 04、05 票以及主会话追加的旧测试规则核实。

## 实施结果

- CATALOG-01 将授权申请类型筛选转换为 Select 所需的 label/value，显示真实中文名称，提交数字 0、1、2、3。历史类型 3 的列表与详情名称补为“开放平台接口申请”。
- CATALOG-02 日期由真实 RangePicker 的 Dayjs 值格式化为 YYYY-MM-DD。服务端按北京时间开始日零点与结束次日零点组成闭开区间，包含结束日最后一毫秒。缺省、null、空数组兼容无筛选。非法格式、无效日期、不完整及倒置范围明确返回 400。
- CATALOG-03 增加撤回状态筛选，使用现有数字 6。
- CATALOG-04 已由候选转为确认缺陷。实际 LicensePage 组件中连续查询两次，新响应先回、旧响应后回，旧代码最终显示 STALE fixture。证据见 baseline-race.json。修复为列表请求序号保护，行、总数、错误、加载状态仅由当前请求写入，并在组件卸载时失效旧请求。
- 原 service-company 测试要求源码包含 validateSelected，沿用了已覆盖的强制目录规则。本批替换为实际控制器行为测试，验证手填真实单位名在目录不可用时可到达写入前边界，错误名称提前 400，名称归一化、重发原单位及所有者门禁正确。

## 精确代码与回归文件清单

四个已存在文件有修改。

1. `client/src/delivery/legacy/pages/licenses/LicensePage.tsx`
2. `shared/delivery-source/license.interface.ts`
3. `server/modules/delivery/legacy/modules/subsystem/license.controller.ts`
4. `tests/license-service-company-directory.test.cjs`

新增一份正式回归文件。

5. `tests/license-list-filters.test.cjs`

该目录内均为隔离浏览器夹具、执行脚本和证据，不属于产品页面。未提交、推送或发布。无生产业务写入及发卡。node_modules 为指向主仓依赖的 junction，Git 不跟踪。

## 验证命令及结果

| 命令 | 结果 |
|---|---|
| `node --test tests/license-list-filters.test.cjs tests/license-service-company-directory.test.cjs` | 12 项通过 |
| `node scripts/check-license-closure.cjs` | 共享提交校验、条件字段、配置、原编号及审批保护通过 |
| `node scripts/check-license-canonical-sources.cjs` | 11 项通过 |
| `node scripts/check-license-results.cjs` | 幂等、结果注入防护、审批门禁、真实文件、逐通道校验、平台确认及详情回显通过 |
| `node --test tests/license-parkcode-backfill.test.cjs tests/license-parkcode-approval-sync.test.cjs` | 25 项通过，包含预期模拟失败日志 |
| `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json` | 退出 0 |
| `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json` | 退出 0 |
| `node node_modules/oxlint/bin/oxlint client/src/delivery/legacy/pages/licenses/LicensePage.tsx shared/delivery-source/license.interface.ts server/modules/delivery/legacy/modules/subsystem/license.controller.ts tests/license-list-filters.test.cjs tests/license-service-company-directory.test.cjs --quiet` | 退出 0 |
| `git diff --check` | 通过 |

终端 PATH 没有 npm，已直接调用 package.json 相同的 TypeScript CLI。

实际组件浏览器验证使用 ego-browser 的 DOM evaluate，未调用系统鼠标、键盘或前台窗口操作。使用实际 LicensePage、React 与 AntD，后端响应和未使用的创建/授权子表单作为隔离边界。

浏览器验证共 39 项检查通过，见 browser-verification.json。包括四种申请类型的实际下拉选择及数字值、撤回实际选择、日历选择 2026-12-16 至 2026-12-18、精确请求、旧成功响应覆盖、旧失败响应对加载状态的影响、当前失败和重试、实际页码 2/3 乱序，以及保存回调按当前页码和筛选刷新。保存回调使用隔离按钮触发实际列表的 onSaved，不代表申请创建或审批实发已验收。

如需重新执行浏览器复验，先运行 `node .scratch/release-readiness-license/browser-fixture.cjs`，再用 ego-browser nodejs 导入绝对路径的 browser-verification.mjs。验证结束后另起一轮导入 browser-finish.mjs。该回归脚本创建独立 task space，使用本机 18874 端口。

服务端测试调用实际 LicenseController 并检查 Drizzle 生成的过滤 SQL 和参数，以隔离数据集验证边界、过滤、总数及分页。未连接生产数据库。

## 追加服务商结论及剩余边界

主会话询问的服务商 admitted/approved 差异已确认。Base providers 经 DeliveryDirectoryService 同步到 SQL serviceProvider，仍在正式路由的旧 archive 服务商列表及 options 读取该镜像，mapProviderRow 将 admitted 回退为 pending，导致“已准入”显示“待审核”。仅能确认显示差异，是否可选仍取决于 active 条件。追加报告已写入主集成树 `.scratch/release-readiness/audits/provider-admission-followup.md`，交由基础目录票增量修复，避免修改主会话负责的共享目录文件。

真实审批、正式 Base ParkCode 回写与外部软件生效需要真实申请实例，本批隔离测试不替代生产业务验收。严格日期契约会拒绝旧调用传来的非 YYYY-MM-DD 日期文本，这属于防止静默错误筛选的明确修复。
