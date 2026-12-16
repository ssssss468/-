# 我的工单列表 500 修复

2026-12-16 生产复现。`GET /api/delivery-migrated/mobile-work` 连续返回 HTTP 500，页面等待后显示读取失败。线上日志定位到 `AcceptanceExecutionService.candidateIds`，PostgreSQL `22P02`，参数表中普通文本 `561B0EF7...` 在查询计划中被转换为 JSON。

修复将验收指派参数按键前缀读取，在应用层逐条安全解析。匹配指派人、线上验收与线下项目负责人候选的原有条件均保留。非 JSON 值和无效工单 ID 跳过，不让整个列表报错。`scripts/check-mobile-work-candidates.cjs` 先在旧实现复现 `22P02`，修复后验证坏参数跳过、已有指派与其他候选同时保留。

生产回读脚本 `check-mobile-work.cjs` 仅输出状态、耗时、结果形态与精简错误。它从本机既有登录会话读取凭证，不打印凭证。发布后须再次运行并检查手机页面实际内容。
