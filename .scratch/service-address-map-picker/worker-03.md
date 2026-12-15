# Worker 03：勘察/售后通用工单服务地址选址

日期：2026-12-15。状态：本分支实现及隔离验收通过，待主会话在任务01后集成验收；未提交、合并、推送或发布。

交接结论：本 worker 工作已完成，不等待01。已验证的是**真实组件 + 受控 HTTP 请求 + 真实 updateInfo 方法/内存数据库**；**生产无写入**。01合入后的统一回归由主会话执行。

## 范围、依据与版本

- 直接编辑用户指定物理 worktree：`C:/Users/AZP-G0568/.codex/worktrees/ais-address-map-general/aiservice-src`。
- 已读取 spec worktree 中 `.scratch/service-address-map-picker/spec.md`、`impact-inventory.md`、`issues/03-general-ticket-map.md`，以及工作区 AGENTS、总基线 v3.20、自验清单、系统链接清单和本仓库 AGENTS。
- 本次用户明确批准03，覆盖总基线中勘察/售后不做通用开发的旧范围；仅做本票地图入口，不恢复已移除的勘察新建功能。
- HEAD 及本地 origin/sprint/default 均为 `9d24acc02fac1bf75689db5d3e9ba0807e48b1d7`，开局工作树干净。
- `git fetch origin` 已尝试但失败：Git 凭据助手调用 `lark-cli` 时找不到命令，随后报无法读取 HTTPS Username；PowerShell 的 `where.exe lark-cli` 同样未找到。因此本轮没有成功更新远端，也没有重新查询线上 release。规格中最后一次版本证据为 release `7719524371446696891` finished @ `276ee4d`，这是继承证据，不是本轮重新核实。主会话集成/发布前必须重新核验。
- 收尾时用户转述主会话最新核验：fetch=`9d24acc`、release commit=`276ee4d`，线上地图三个GET真实通过；主会话集成夹具已运行真实React create/edit/survey/aftersales。本条为主会话提供的证据，补充上述本 worker CLI 限制，不算本 worker 自行执行或生产写入；01合入后仍由主会话统一回归。
- 本 worker 只改 `TicketInfoEditor.tsx`、本文及 `worker-03-*` 专属测试/证据；没有改其他组件、server、shared、docs、基线或外部 HTML。文档与线上同步由主会话按总票闭环。

## 影响清单与最终行为

| 范围 | 实现及影响 |
| --- | --- |
| 通用编辑地址输入 | 服务地址右侧同排增加 `type="button"` 地图选址，采用既有 Button/Input |
| 选择器 | 直接复用 DeliveryLocationPicker，Props 仍为 longitude、latitude、address、onClose、onSelect |
| 候选与确认 | 搜索、点击、拖动等候选仅在选择器维护；确认后单次 setValues 回填 serviceAddress/province/city/district |
| 临时坐标 | 独立 React 状态，只用于同轮编辑再次打开地图；不加入 values、POST、签到、项目档案或存储 |
| 地图取消/关闭 | 原业务字段及此前已确认的临时点不变，未确认候选随选择器卸载丢弃 |
| 手工修改 | 手改服务地址或省市区立即清除临时坐标；原契约允许手工分别维护字段，本票不增加自动识别/来源标记或行政区必填规则 |
| 编辑会话 | 普通入口与 `?edit=1` 入口重新取 ticket 初值并重置地图/错误状态；关闭整次编辑清除临时状态；initiallyOpen/hideTrigger 模式兼容 |
| 保存与失败 | 保存接口/7字段契约不变，无 addressSource；保存中禁用输入及地图按钮；失败保留表单与确认点供重试；成功按既有逻辑失效列表/详情缓存 |
| 旧请求 | 本通用编辑器不存在地址自动识别请求；关闭地图会卸载选择器，真实现有选择器的 sequence 隔离旧逆解析，已测关闭后旧响应不能覆盖新确认值 |
| 权限/流程 | 沿用原入口和 POST，不新增授权、状态、负责人、关联、通知、签到或交付任务写入路径 |

## 全量入口检索

执行 `rg -l 'serviceAddress|服务地址' client/src client/public --glob '*.tsx' --glob '*.html'`，并检索 `TicketInfoEditor` 调用。

| 入口/展示面 | 处理与边界 |
| --- | --- |
| TicketDetailPage 非 delivery 分支 → TicketInfoEditor | 本票覆盖勘察/售后通用信息编辑 |
| TicketEditDialog 非 delivery 分支 → initiallyOpen/hideTrigger 的 TicketInfoEditor | 同一实现覆盖列表行编辑；夹具验证此 Props 模式，未运行完整列表页 |
| 通用编辑器 `?edit=1` | 夹具实际渲染并验证打开及地图按钮 |
| DeliveryCreateDialog | PC交付创建，任务01负责 |
| DeliveryFieldsPanel（详情及 TicketEditDialog 交付分支共用） | PC交付编辑，任务01负责 |
| client/public/mobile-delivery-home.html | H5交付创建与详情浮层，任务02负责 |
| DeliveryLocationPicker | 共享选址，不另造组件；本轮未修改，任务01升级后需重验 |
| TicketInfoCards、TicketInfoCard、WorkInfoDetails | 只读读取，不加编辑入口 |
| ProviderAssignmentDetails、ProjectAssociationPage | 只读服务地址，不扩张权限 |
| MyWorkPage | 地址筛选及任务地址展示，不是服务地址写入 |
| TicketTimeline、RespondCheckinForms | 到场/轨迹/签到实际位置，业务含义不同，保持原用途 |
| 项目/客户档案与服务网格 | 独立领域地址，本票不更改 |

检索范围内没有发现除上述入口外的工单服务地址可编辑入口。只读展示传播的全应用实测仍交主会话集成完成。

## 实际组件、请求、保存读回验证

使用 ego-browser skill，先读取 SKILL.md 并运行 `ego-browser skill`（v2.3.1）；浏览器交互全部通过 `page.evaluate()` 的 DOM 事件、读取和 CDP 视口设置。没有使用系统鼠标、窗口激活、键盘、原生粘贴或桌面自动化。验收 TaskSpace 已 finish 并关闭。

专属夹具 `worker-03-fixture.cjs`：

- Vite 内存构建并渲染真实 TicketInfoEditor、现有真实 DeliveryLocationPicker、canonical UI、React Query 和 Router；未替换编辑器/选择器实现。
- 替换边界仅为高德 SDK、axios 传输适配及数据库/外部依赖；地址搜索和逆解析由本地 HTTP 返回受控响应。
- 实际表单 POST 到本机 `/api/delivery-migrated/tickets/:id/info`，调用从源码转译加载的真实 `TicketFlowService.updateInfo`；DB update 用内存表实现，真实方法生成日志。保存完成后通过 GET、React Query 失效及重新编辑读回。
- 夹具断言 POST 仅含7个契约字段；实际 `.set` 仅含该7字段及 updatedAt/updatedBy。关联/交付依赖设为禁止调用代理，额外调用会使测试失败。
- 这是 HTTP + 真实业务方法 + 内存 DB 边界验证，不是生产接口、真实数据库、完整 Nest controller/DTO/鉴权验证，不声称已完成线上保存或用户权限验收。

结果：勘察33项 + 售后33项 = **66项行为断言全部通过**；另两种外部打开模式在390px视口的按钮同排/不超屏检查通过。

覆盖内容：

- 按钮不提交、地址预填、不从签到取坐标、候选不改表单、地图取消和 X 关闭保留字段。
- 未确认点不复用、定位拒绝后可继续选点、确认同时回填四字段并关闭地图。
- 同轮重开使用临时点、手改地址及行政区清点、搜索候选仅确认回填。
- 逆解析失败不可确认且保留表单、重新选点恢复、关闭后延迟响应不覆盖新选点、拖动结果回填。
- 保存失败留值且不写库、保存中禁用输入和选址、恢复后保存成功。
- 两类工单真实 updateInfo 白名单保存、GET详情读回和地址日志。
- POST 无坐标/镇街/addressSource/签到/任务字段；已存签到、状态、负责人、项目及 revision 不变。
- 再次编辑读回地址且无持久坐标、取消整次编辑放弃草稿、不改地址可单独保存标题、仅成功保存产生白名单写入。
- initiallyOpen/hideTrigger、`?edit=1` 及390px地址按钮布局。

证据：

- `worker-03-results.json`：逐项断言结果及外部打开模式检查。
- `worker-03-fixture-evidence.json`：两类内存工单最终值、全部 POST、实际白名单写入及真实方法日志。

复跑（PowerShell；依赖沿用现有 node_modules junction，不安装）：

1. 从本 worktree 运行 `node .scratch/service-address-map-picker/worker-03-fixture.cjs`，保留进程；使用全新进程清空该夹具自己的内存数据。
2. 运行 ego CLI 的 `nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-address-map-general/aiservice-src/.scratch/service-address-map-picker/worker-03-ego-open.mjs')"`。
3. 同样运行 `worker-03-ego-test.mjs`，输出结果 JSON；可用本机 GET `/__state?type=survey` / `aftersales` 核验内存数据和日志。
4. 新一轮运行 `worker-03-ego-finish.mjs` 关闭本任务空间，再停止本机夹具进程。

本机 ego CLI 绝对路径：`C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe`。

## 静态核验与限制

- client/server 类型检查均通过：`node node_modules/typescript-native/bin/tsc --noEmit --incremental false --composite false --project tsconfig.app.json` / `tsconfig.node.json`。关闭增量与 composite 避免生成越界缓存文件。
- `node node_modules/oxlint/bin/oxlint . --quiet` 通过，无输出；`git diff --check` 通过。
- PowerShell 无 npm 命令，使用已安装包的 Node 入口完成检查，未安装依赖。专属 Vite 组件夹具构建通过，未运行全应用生产构建。
- 首次夹具构建缺少现有 inspector.dev.css alias，已在专属夹具修正；首次异常断言使用普通 Error，组件按既有逻辑显示兜底文案，已修正夹具为实际 axios response.data.error 形状，再完整重跑通过；业务源码没有为测试修改错误语义。
- 任务01新版选择器尚未集成：需主会话在01完成后重跑以上组件/请求回归，再补真实高德搜索/逆解析、配置鉴权、失败重试及真实设备权限验证。
- 未做生产改写、发消息、真实外部地图请求或真实签到；没有提交/合并/推送/发布；没有 spawn 子代理。主会话负责最新远端及线上版本核验、全页面入口与只读传播、生产授权边界和发布文档同步。
