# 项目、子系统、ERP、授权及服务责任核查

核查日期为 2026-12-16，源码基线为 `4730e059020801d41fdc4e775bbab8ee29b3860e`。本报告依据实际路由、共享组件、服务端读写链和本地确定性复现。未对生产业务进行写入，也未据此宣称真实审批、授权开通和跨账号办理已验收。

## 已确认缺陷

### CATALOG-01 授权申请类型筛选传入错误的选项结构

Status: confirmed
Priority: P2

- `shared/delivery-source/license.interface.ts:67` 的 `LICENSE_APPLY_TYPE_FALLBACK` 与 `LICENSE_APPLY_TYPE_FILTER` 使用 `{id,name}`。
- `client/src/delivery/legacy/pages/licenses/LicensePage.tsx:380` 将该常量直接传入 AntD Select 的 `options`，没有设置 `fieldNames`。
- 同一模块创建入口在 `LicenseCreateForm.tsx` 正确转换为 `{label:name,value:id}`。列表筛选选项因而与创建入口不一致，不能可靠显示并提交申请类型。
- 修复应复用同一申请类型枚举，将列表选项映射为标准 Select 结构。保留创建仅有 0、1、2，历史筛选包含 3 的业务规则。
- 验证应实际打开筛选下拉，检查四项文字及值，选择 0、1、2、3 后检查列表请求参数并验证结果范围。

### CATALOG-02 授权申请时间筛选没有形成有效服务端条件

Status: confirmed
Priority: P2

- `LicensePage.tsx:173` 使用 `String(dayjsValue)` 序列化日期。
- `LicensePage.tsx:386` 使用 RangePicker，其值为 Dayjs 对象。
- `license.controller.ts:242–246` 在收到的字符串末尾拼接 `T00:00:00` / `T23:59:59`，无效日期则静默省略日期条件。
- 本地使用实际安装的 Dayjs 复现。选择 2026-12-16 后 `String(dayjs(...))` 为 `Tue, 15 Dec 2026 16:00:00 GMT`，再拼接 `T00:00:00` 后 `new Date` 无效。界面显示已筛选，后端实际返回全时间范围。
- 修复应传递 `YYYY-MM-DD`，后端明确北京时间日界、校验日期及先后顺序，对错误范围报错。结束时间建议使用次日开区间，覆盖末秒内的毫秒。
- 验证应覆盖单日、跨月、起止日倒置、无效日期、开始零点和结束日最后毫秒，以及真实页面提交的请求。

### CATALOG-03 已撤回申请缺少筛选选项

Status: confirmed
Priority: P2

- `shared/delivery-source/license.interface.ts:191` 的 `LICENSE_APPLY_STATUS_OPTIONS` 仅包含全部及 0、1、3、4、5。
- 相邻 `LICENSE_STATUS_LABEL` 已有 `6: 撤回`，服务端撤回动作也写入 6，列表接口支持按 `apply_status` 过滤。
- 因而记录能显示撤回状态，却无法按同一状态筛选。
- 修复应增加 `撤回=6`，验证选择后请求值及结果，并保留全部选项 -1。

## 待复现候选

### CATALOG-04 授权列表请求存在返回顺序覆盖风险

Status: candidate
Priority: P2

`LicensePage.tsx:162–186` 的列表加载缺少请求序号或取消控制。快速切换筛选或页码可能使较早请求覆盖新请求。详情读取已经使用 `detailRequest` 保护。源码尚未充分证明用户可见错误，需用两个可控延迟的列表响应实际复现，再决定修复。不要把候选列为已确认生产故障。

## 已核对一致的链路

| 模块与入口 | 字段、选项与来源 | 结论及边界 |
|---|---|---|
| 全局子系统管理、项目子系统页、授权子系统候选 | `业务系统名称`、`软件类型`、`业务系统parkcode`、`来源parkcode`、`所属项目`、`实例核实状态`、解决方案及有效期均走正式 Base。项目页与全局页复用 `SubsystemCatalogService`，授权候选也委托该服务 | 来源一致。正式码优先，来源码显示待核实。项目页为摘要，全局页有详情与核实状态筛选，属于上下文展示差异 |
| 工单关联正式项目、新建正式项目 | 项目名称、详细地址、售后责任归属、经销商、指定接单负责人、备注。地址派生网格，服务端校验本人网格、人员在岗及经销商归属 | 新建由 `ProjectSetupService` 校验，写 Base 后回读。创建和保存工单关联分别完成，幂等请求保留。未真实新建生产档案 |
| 工单关联正式子系统、新建正式子系统 | 子系统名称、软件类型、所属项目、解决方案标签、备注、待核实状态。标签取正式 Base 字段选项并校验支持影像分类 | 项目绑定与本人权限服务端复核。正式 ParkCode 和有效期保持正式来源，新建空码不猜造。未真实新建生产档案 |
| 授权创建、原编号修改重提 | 同一 `LicenseCreateForm`，申请类型 0/1/2。正式子系统引用、软件类型及项目绑定校验。正式编码只读，销售资料按合同来源 | 共享表单与服务端重新取数。原编号重提、所有者和状态门禁有保护 |
| 授权详情、结果办理、ParkCode 回填 | 三类结果共用 `licenseAuthorizationError`。平台确认真实开通，普通软件一份授权文件，按通道授权逐通道一份文件并核对原通道 | 详情保留提交值与当前正式码，回填重试可见。审批通过与授权完成分别记录 |
| ERP 合同查询、选择、入库 | ERP 合同编号为唯一回查依据。分页由 ERP 的 `StartRow` / `Limit` 执行，选择后 `ensureLocal` 重读正式 ERP、校验唯一与已审核，再映射本地 | 旧文档中“一次返回全量 1 万条”的问题不能作为当前缺陷重复报单 |
| 全局服务责任、项目内服务责任 | 同一 `ContractResponsibilitiesPanel`，共享合同类型、条款状态、责任状态、有效期、类型、来源选项 | 共享展示与筛选。人工批建校验真实项目合同关系、日期、条款及幂等。自动责任事件键保持原语义 |

## 路由和历史代码裁决

实际 `/projects/:id` 使用 `pages/service-center/ProjectDetailPage`，`/delivery/projects/:id` 使用交付摘要并指向正式项目档案。旧 `pages/project-detail/ProjectDetailPage.tsx` 没有挂在现行路由上，不应将其历史 SQL 子系统行为列为正式页面缺陷。

## 外部验收边界

- 真实软件授权审批、批准后正式 Base ParkCode 写入、有效许可及外部软件生效仍需要真实申请与审批实例。当前无真实申请不能视为已跑通该闭环。
- 旧 9527 服务单位目录不可用时，现有规则允许填写真实单位名。不要恢复旧目录必选门禁。
- 云通道来源曾有真实超时记录，本轮未重新访问生产核验。该项应按外部依赖未验收记录。
- 子系统全局浏览仍按只读档案约定，工单内授权的新建和正式 ParkCode 回写是明确的任务业务动作。

完整字段矩阵见同目录 `field-matrix-catalog.json`。本批建议先开发 CATALOG-01 至 CATALOG-03，再通过可控异步页面测试裁决 CATALOG-04。
