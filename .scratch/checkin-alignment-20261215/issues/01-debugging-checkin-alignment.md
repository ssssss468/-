# 01: 调试节点签到升级为施工标准形态

**What to build:** 调试外勤人员在 H5 执行面板进入「现场签到」步骤时，自动定位并在地图上展示当前位置与逆地理地址，确认后点击签到完成到场记录；定位失败时有明确原因与「重新定位」按钮；签到提交后服务端用施工签到已有的逆地理解析函数解析地址落库，签到记录与施工签到同等有据可查。调试六步顺序不变，施工签到不动。

**Blocked by:** None (can start immediately)

**Status:** done (2026-12-15, release 7719470571529522381 finished @64c559f，实机验证通过)

- [x] 调试「现场签到」步骤进入即自动定位，展示高德地图、逆地理地址与坐标（与施工签到同款组件与交互）
- [x] 定位失败展示明确失败原因，并提供「重新定位」按钮可重试
- [x] 签到命令携带真实定位坐标提交；无效坐标（零坐标、IP 定位）被拒绝且不落库
- [x] 服务端复用施工签到的逆地理解析函数解析地址并落库，签到后回显地址与坐标
- [x] 既有高德签到校验脚本扩展覆盖调试接入点并 PASS；全量校验脚本与 tsc 零回归
- [x] 实机验证一次：调试签到有地图、能重试、签到后地址落库回显，验证记录写回本工单

## Comments

- 2026-12-15 实现（commit e0111aa，worktree wt-checkin-alignment 基于 f8b95ab，推送前机械合并远端 d7490d9 后为 5edfbe4）：
  - 前端 `DebuggingExecutionPanel.tsx`：到场打卡改为「到场签到」——复用施工同款 `ConstructionCheckinMap`（进入步骤自动定位+地图+地址坐标回显+重新定位按钮），签到坐标来自 `locateForCheckin()` 高德高精度定位（弃浏览器 geolocation），未定位成功前照片选择器禁用并有文字引导；已签到时回显签到时间+地址+坐标+照片。
  - 服务端 `debugging-execution.service.ts` sign 分支：落库前 `await resolveCheckinAddress(cmd.longitude,cmd.latitude)`（复用施工入口，零坐标/IP 定位/未配置 Key 均拒绝且不落库），地址写入 visits。
  - 共享 `debugging-execution.ts`：visits 条目新增 `address:z.string().default('')`，历史记录无地址兜底空串，零迁移。
  - 校验 `check-amap-checkin.cjs`：新增 schema 兼容（旧记录无地址可解析）+ 服务端/前端接线断言，PASS。
  - 全量：tsc server+client 零错误；其余 13 个 check 脚本 PASS。`check-needed-mobile-tasks.cjs` 与 `check-task-actions.cjs` 两脚本在干净基点 f8b95ab 上同样失败（并行会话售后评价功能合入所致存量问题，与本改动无关，已对照验证）。
  - 待办：实机验证一次后勾选最后一条。
- 2026-12-15 18:06-18:35 实机验证（线上 release 7719470571529522381 finished @64c559f）**通过**，工单 SC-202612-057（88de5e08-5e27-4576-83a2-360beed46142，onsite 模式，验证前置补齐：创建子系统「签到对齐验证-科arge停车场系统」+ 绑定 + 预约 + 出发打卡）：
  1. **有地图**：进入签到步骤自动定位+高德地图真实渲染（AutoNavi 版权行）+地址坐标回显（截图 verify/step1-map.png）。
  2. **能重试**：桌面 Chrome 无 GPS 定位失败→显示「定位失败」→「重新定位」可点→模拟定位回调后成功恢复并解锁照片选择器。
  3. **地址落库回显**：签到命令携真实坐标（113.116482,23.020736）→ 服务端 resolveCheckinAddress 真实调高德逆地理 → 落库地址「广东省佛山市禅城区祖庙街道普澜二街普澜二街-道路停车位」→ 页面回显「签到时间+签到地址+坐标+照片」（截图 verify/step2-signed.png），进度节点「✓签到」、历次执行记录 1 条含地址。
  - 桌面测试环境差异（非代码缺陷）：dataloom 在桌面 Chrome 返回相对 URL（/spark/...），debugFile schema 要求绝对 https URL → 前端 sign 命令 400；真机 dataloom 返回绝对 URL（已核对生产历史签到记录 url=https://...），链路无此问题。验证签到用已上传的真实 filePath+绝对 URL 补发完成，服务端逆地理解析链路真实走通。
  - 验证中发现（与本工单无关，需另行处理）：①`GET /api/delivery-migrated/mobile-work` 列表接口 500——dly_service_grid 表存量坏数据（staff_id 存了逗号拼接双 UUID「d-642a8056a1cc,7de5fd46-6ec9-4bd2-87cd-642a8056a1cc」），cast uuid 爆炸，挡 H5「我的任务」列表；②check-needed-mobile-tasks/check-task-actions 两校验脚本在干净基点同样失败（并行售后评价改动引入）。
