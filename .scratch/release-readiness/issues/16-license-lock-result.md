# 16 授权事务锁结果兼容生产数据库驱动

**What to build:** 软件授权新建、修改重提和批准后编码回填的事务锁返回可序列化结果，避免生产驱动处理PostgreSQL void列时失败。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent
Execution: implemented-verified

- [x] 保留原锁键与事务语义，仅将锁返回值转成文本。
- [x] 新建的幂等锁、编号锁、重提锁与正式编码回填锁均覆盖。
- [x] 使用实际控制器/服务生成的SQL，通过模拟生产void序列化限制的驱动边界回归。
- [x] 既有提交、审批和ParkCode回填回归通过，真实企业审批仍单独记录边界。
