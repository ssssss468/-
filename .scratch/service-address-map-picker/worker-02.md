# worker 02 · H5 服务地址地图选址

日期：2026-12-15。状态：H5 本地开发及受控行为验证完成，待 01 通过后主会话集成验收。未提交、未合并、未推送、未发布。

## 边界与影响

- 直接编辑物理 worktree `C:/Users/AZP-G0568/.codex/worktrees/ais-address-map-h5/aiservice-src`，基点 `9d24acc`，开始时 `git status --short` 为空。
- 授权写入仅 `client/public/mobile-delivery-home.html`、本文件及专项验证脚本。shared、server、React、公共文档均不改。主会话负责基线、外部 HTML 等集成文档。
- 已读工作区/仓库/全局 AGENTS、总基线、自验清单、系统链接清单、规格、影响盘点和 02 任务。
- H5 创建增加地图候选窗口；确认后原子回填地址、四级行政区与 GCJ-02 坐标，刷新现有网格负责人；手输继续正向识别。窗口取消不写表单。
- 地图确认废弃旧防抖和已发识别响应；清空地址时同步废弃旧负责人响应。resetForm 同样废弃未完成的识别和地图操作。
- 现有详情与完成态继续消费相同地址字段；不改变流程、任务人员、签到和通知。

## 接口约定

- 所有地图请求沿用应用前缀 `/app/app_17jva2s4uvj/api/delivery-migrated/`、`credentials: include`、页面既有 `x-suda-csrf-token`。
- `GET delivery/map-config` → `{key,securityJsCode,serviceHost}`；加载 SDK 前设置 `_AMapSecurityConfig`，serviceHost 优先；不请求或输出服务端 Web Service key。
- `GET maps/search?keyword=...` → `{items:[{id,name,address,longitude,latitude}]}`。候选必须明确点击，不自动采用首条。
- `GET maps/reverse?longitude=...&latitude=...` → 现状 `{serviceAddress,province,city,district,town,longitude,latitude}`，无结构改动；确认要求完整地址、省市区和合法坐标，town 能取则回填，否则空串，由原有网格区县兜底规则决定能否提交。2026-12-15 用户审查纠正：不得新增镇街必填规则，已移除最初的 town 拦截。
- 主动点击当前位置才调用高德 Geolocation；不自动申请定位，拒绝/超时仍可搜索和点图。
- 与 01 已锁契约：`POST tickets/delivery` **顶层** `addressSource?: 'map'|'text'`，不放入 values。地图确认为 map；手改立即失效解析，随后提交 text。values 沿用现有地址和坐标字段。
- 01 负责服务器端地图来源校验；01 通过后才进行真实保存读回集成验收。

## 版本核验

- `git fetch origin`：失败，Git credential helper 的 Bash 找不到 `lark-cli`（`could not read Username`）；当前 PATH 同样找不到 lark-cli。未修改全局配置或安装依赖。
- 规格记录的线上锚点：release `7719524371446696891` finished，commit `276ee4d`；本 worker 尚未独立重核验线上 release，不能视为最新线上证据。

## 验证

工作目录均为本 worker 的物理 worktree，未安装依赖，复用已有 node_modules junction。`npm` 不在当前 PATH，使用等价 Node 入口执行仓库检查。

### 实际 H5 DOM/CDP 行为

已读 `C:/Users/AZP-G0568/.agents/skills/ego-browser/SKILL.md`，并执行：

```powershell
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' skill
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-address-map-h5/aiservice-src/.scratch/service-address-map-picker/verify-worker-02.mjs')"
& 'C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe' nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-address-map-h5/aiservice-src/.scratch/service-address-map-picker/verify-worker-02-boundaries.mjs')"
```

- 第一脚本 **46 项通过**，44 次受控请求、2 次 SDK 加载尝试、3 次受控定位。加载真实 `client/public/mobile-delivery-home.html`，执行它的完整脚本、DOM 事件和创建请求构造；HTTP、地图 SDK 及定位均由本地夹具接管，localStorage 使用隔离内存。
- 第二脚本 **13 项通过**，另有 390px 布局断言通过。合计 59 项行为断言；320×640 和 390×844 下按钮高度至少 44px，无横向溢出，候选及窗口有独立滚动能力。
- 覆盖：SDK 网络失败重试、配置读取失败重试、加载期间编辑搜索词、serviceHost/securityJsCode 两种安全配置、已有坐标中心/地址预填、不自动定位；同名候选及行政区、候选文本安全、无结果、搜索重试、候选点击、地图点击、标记拖动、逆解析重试、缺区拦截、直辖市。
- 用户审查纠正后新增：**空 town 可确认**；确认保留空镇街，`project-manager?...&town=` 采用现有区县兜底，返回负责人后 `managerError()` 为空。这里的区级匹配返回值为受控夹具，不冒充真实网格服务实测。
- 覆盖取消/遮罩/Escape、不修改表单及负责人、关闭销毁地图；已发文本识别响应迟到、待发 600ms 防抖、负责人查询迟到、点击/拖动乱序、修改搜索词废弃旧响应、关闭重开及 resetForm 后迟到响应。
- 定位主动触发；成功通过 reverse 回填、拒绝可继续搜索、超时可重试，超时后的迟到定位回调无效；不使用签到逻辑。
- 使用真实表单 submit 事件：map/text 均提交**顶层** addressSource，values 内无来源字段；坐标及行政区一致；失败保留表单可重试；成功展示受控工单号；列表/详情浮层保留相同地址、坐标、负责人及运营方信息。无网格阻止提交，提交中阻止开图与重复提交。
- 页面无未捕获脚本错误；浏览器仅 `evaluate` 和 CDP，DOM `.click()`/事件派发，未调用系统鼠标、原生键盘、窗口激活或焦点控制 API。验证结束已执行 `task.finish({keep:[]})`，测试页关闭。
- 验证中已修正加载中改搜索词导致初始化失效、定位超时后迟到回调仍可能选点两处竞态。

### 静态和既有回归

执行：

```powershell
node .scratch/service-address-map-picker/verify-worker-02-checks.mjs
node .scratch/service-address-map-picker/verify-worker-02-checks.mjs --inline-only
git diff --check
git status --short --untracked-files=all
```

- H5 实际内联 JavaScript 经 `vm.Script` 语法检查通过。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json`：通过。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json`：通过。
- `node node_modules/oxlint/bin/oxlint . --quiet`：通过。
- `node node_modules/stylelint/bin/stylelint.mjs 'client/src/**/*.css' --quiet`：通过。
- 内联 CSS 单独调用现有 Stylelint 配置：HEAD 基线 0 warnings，本次 0 warnings，无新增。
- `node scripts/check-amap-checkin.cjs`：通过，既有 GCJ-02/签到解析兼容检查。
- `node scripts/check-subsystem-source.cjs`：通过。
- `git diff --check`：通过。最终仅修改一个业务 HTML，新增本文件和三个专项验证脚本。
- 聚合脚本首轮完成上述 7 项命令后，在加载 Stylelint API 时遇到 Windows ESM 绝对路径错误；已改用 `pathToFileURL`，单独 `--inline-only` 补跑并通过，不重复运行已通过的仓库检查。

### 主会话真实地图只读证据

已读取 spec worktree `.scratch/service-address-map-picker/production-map-readonly.json`：

- `businessWrites:false`。
- `/delivery/map-config`：200、JSON、configured=true。
- `/maps/search`：200、JSON，8 条候选。
- `/maps/reverse`：200、JSON，返回广东省/佛山市/顺德区/伦教街道、地址及坐标。

这是**主会话**执行并提供的真实地图 GET 证据，本 worker 没有重复调用或把它声明为 H5 真机端到端结果。

## 集成及未验证边界

- 仍需 **01 服务端来源校验通过**后，由主会话在集成环境执行真实 H5 创建及详情接口读回；本次受控创建不证明服务端校验、数据库持久化或通知链已通过。
- 未实测真实高德 SDK 瓦片/渲染与触屏拖动、飞书 iframe 登录态和 CSP、安全代理实际加载、真机定位授权/设备位置；SDK 20 秒加载超时分支未单独触发，加载失败与重试已受控验证。
- 未进行 PC 详情/执行详情真实数据读回、生产建单、保存、发卡、消息或任何生产业务写入。
- git fetch/release 独立重核验受当前 CLI 缺失限制；主会话集成前应重新核对远端与 finished release，不能用规格历史锚点替代。
- 主会话负责公共文档、总基线及外部流转 HTML 同步；本 worker 按用户范围没有写这些文件。

## 最终文件清单

1. `client/public/mobile-delivery-home.html`
2. `.scratch/service-address-map-picker/worker-02.md`
3. `.scratch/service-address-map-picker/verify-worker-02.mjs`
4. `.scratch/service-address-map-picker/verify-worker-02-boundaries.mjs`
5. `.scratch/service-address-map-picker/verify-worker-02-checks.mjs`
