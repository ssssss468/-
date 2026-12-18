# 服务地址地图选址 · 主会话集成验收

2026-12-15；集成分支 codex/service-address-map-spec，起点 origin/sprint/default 9d24acc。发布前线上 finished release 7719524371446696891，commit 276ee4d，error_logs=[]。

## 已完成

01/02/03 三票由独立 worker 实施；主会话逐项审查 diff，再用 patch 应用到本集成 worktree。没有改动其他会话工作树、没有系统鼠标/焦点/键盘自动化。

| 验证 | 结果与边界 |
|---|---|
| `node scripts/check-service-address-map.cjs` | 主会话合并后 PASS。真实 reverse/createDelivery/save/DTO/schema/日志方法，外部地图HTTP和数据库为隔离边界；覆盖伪造、仅坐标变化、无网格、历史兼容、负责人回写、人员附件保留和revision冲突 |
| PC 新建实际 React 组件 | 主会话 ego DOM 9项 PASS，见 integration-create-results.json；搜索候选、确认回填、取消、旧识别后到、请求来源、坐标与运营方字段保留；创建API为隔离夹具 |
| PC 编辑实际 React 组件 | 主会话 ego DOM 11项 PASS，见 integration-edit-results.json；定位拒绝后仍可搜索，拖动预览不改值、保存失败重试、PUT来源和revision、负责人预览不冒充手改、保存读回 |
| 列表/详情入口 | TicketEditDialog 和 TicketDetailPage 均核对为共用 DeliveryFieldsPanel；已验证共用组件运行，未在生产分别点击两条路由 |
| 勘察/售后实际组件 | worker各33项共66项PASS，见worker-03.md与worker-03-results.json。受控HTTP及真实updateInfo方法/内存数据库，保存失败重试、成功读回、日志和白名单；主会话审查集成 |
| H5实际DOM/CDP | worker59项PASS，320/390px布局通过，见worker-02.md；覆盖搜索/定位/点击/拖动、取消、错误重试、竞态、来源载荷、缺town区级兜底；主会话审查集成 |
| 真实生产地图API | map-config、search、reverse三个只读GET均200，见production-map-readonly.json |
| 真实高德SDK页面接入 | 主会话 ego 集成页面加载真实AMap.Map并创建容器，经只读代理搜索伦教街道办事处、选候选、逆解析及确认回填通过，见integration-real-map-results.json。无生产业务写入 |
| 前端/后端类型 | 合并后分别执行typescript-native tsc，退出码0 |
| Oxlint | 合并后退出码0 |
| Stylelint | worker仓库CSS检查通过；主会话重跑H5内联CSS检查，baseline=0/current=0/added=[] |
| Nest构建 | 合并后SWC编译158文件通过 |
| Vite构建 | 合并后4902模块构建通过；仅既有配置/分包提示 |
| 签到地图共享加载器 | 合并后check-amap-checkin PASS |
| 子系统唯一来源 | 合并后check-subsystem-source PASS |
| 空白/范围 | git diff --check通过；仅本需求增量，保留运营方恢复及交底资料等线上功能 |

## 实际交互审查修正

- H5初稿把town作为必填；主会话要求移除，沿用既有区县兜底。worker增加该场景验证后通过。
- PC地图打开后固定初始坐标，避免背景识别回填导致地图重建、候选被覆盖。
- 地址/经纬度任一变化均走服务端核验；编辑预览新负责人但提交原ID，服务端统一回写。
- 所有地图业务测试均通过终端、页面脚本和协议操作，没有控制用户输入设备。

## 未验证边界

未创建生产测试工单、未生产编辑保存、未发业务消息；生产数据库持久化及完整鉴权链路不由隔离测试证明。真机定位授权/精度、触屏点击/拖动以及飞书iframe实际运行未实测。静态资源回读只证明部署版本，不等于真实业务提交验收。

## 发布

待主会话完成最新fetch、release核对、提交、发布及资源回读后补记。当前文档不宣称已经上线。

2026-12-15 发布完成：release 7719535785616051131 finished，commit f92fa51b175d84ae9edc07cc0129ec9d28ab0423，error_logs=[]。生产PC/H5认证页面和新版本资源均200，包含地图按钮、H5控件与来源载荷，运营方信息保留。地图三个只读GET复核200。在线基线副本当前跳登录页，未同步；未发起登录、未操作用户输入设备。
