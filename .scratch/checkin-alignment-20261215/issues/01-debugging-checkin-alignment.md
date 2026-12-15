# 01: 调试节点签到升级为施工标准形态

**What to build:** 调试外勤人员在 H5 执行面板进入「现场签到」步骤时，自动定位并在地图上展示当前位置与逆地理地址，确认后点击签到完成到场记录；定位失败时有明确原因与「重新定位」按钮；签到提交后服务端用施工签到已有的逆地理解析函数解析地址落库，签到记录与施工签到同等有据可查。调试六步顺序不变，施工签到不动。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent → done (2026-12-15, commit e0111aa, pushed 5edfbe4)

- [x] 调试「现场签到」步骤进入即自动定位，展示高德地图、逆地理地址与坐标（与施工签到同款组件与交互）
- [x] 定位失败展示明确失败原因，并提供「重新定位」按钮可重试
- [x] 签到命令携带真实定位坐标提交；无效坐标（零坐标、IP 定位）被拒绝且不落库
- [x] 服务端复用施工签到的逆地理解析函数解析地址并落库，签到后回显地址与坐标
- [x] 既有高德签到校验脚本扩展覆盖调试接入点并 PASS；全量校验脚本与 tsc 零回归
- [ ] 实机验证一次：调试签到有地图、能重试、签到后地址落库回显，验证记录写回本工单

## Comments

- 2026-12-15 实现（commit e0111aa，worktree wt-checkin-alignment 基于 f8b95ab，推送前机械合并远端 d7490d9 后为 5edfbe4）：
  - 前端 `DebuggingExecutionPanel.tsx`：到场打卡改为「到场签到」——复用施工同款 `ConstructionCheckinMap`（进入步骤自动定位+地图+地址坐标回显+重新定位按钮），签到坐标来自 `locateForCheckin()` 高德高精度定位（弃浏览器 geolocation），未定位成功前照片选择器禁用并有文字引导；已签到时回显签到时间+地址+坐标+照片。
  - 服务端 `debugging-execution.service.ts` sign 分支：落库前 `await resolveCheckinAddress(cmd.longitude,cmd.latitude)`（复用施工入口，零坐标/IP 定位/未配置 Key 均拒绝且不落库），地址写入 visits。
  - 共享 `debugging-execution.ts`：visits 条目新增 `address:z.string().default('')`，历史记录无地址兜底空串，零迁移。
  - 校验 `check-amap-checkin.cjs`：新增 schema 兼容（旧记录无地址可解析）+ 服务端/前端接线断言，PASS。
  - 全量：tsc server+client 零错误；其余 13 个 check 脚本 PASS。`check-needed-mobile-tasks.cjs` 与 `check-task-actions.cjs` 两脚本在干净基点 f8b95ab 上同样失败（并行会话售后评价功能合入所致存量问题，与本改动无关，已对照验证）。
  - 待办：实机验证一次后勾选最后一条。
