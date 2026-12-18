# 我的工单列表 500 修复

2026-12-16 生产复现。`GET /api/delivery-migrated/mobile-work` 连续返回 HTTP 500，页面等待后显示读取失败。线上日志定位到 `AcceptanceExecutionService.candidateIds`，PostgreSQL `22P02`，参数表中普通文本 `561B0EF7...` 在查询计划中被转换为 JSON。

修复将验收指派参数按键前缀读取，在应用层逐条安全解析。匹配指派人、线上验收与线下项目负责人候选的原有条件均保留。非 JSON 值和无效工单 ID 跳过，不让整个列表报错。`scripts/check-mobile-work-candidates.cjs` 先在旧实现复现 `22P02`，修复后验证坏参数跳过、已有指派与其他候选同时保留。

生产回读脚本 `check-mobile-work.cjs` 仅输出状态、耗时、结果形态与精简错误。它从本机既有登录会话读取凭证，不打印凭证。发布后须再次运行并检查手机页面实际内容。

第一轮上线 `f86ed7b` 后，JSON 转换错误消失，生产接口仍返回 500。新日志为 PostgreSQL `42846`，`mobile-work.controller.ts` 将多个验收候选 ID 通过模板字符串拼成 `ANY(($6, $7, ...)::uuid[])`，数据库不能把参数记录转换为 UUID 数组。第二轮改用 Drizzle `inArray` 逐个绑定 UUID。无候选且无施工调试人员身份时明确查询 `false`，避免放开列表。`tests/mobile-work-summary.test.cjs` 在旧实现先失败，第二轮修复后通过两项测试。
