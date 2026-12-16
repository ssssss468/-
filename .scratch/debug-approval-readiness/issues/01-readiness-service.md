# 01 审批回填调试就绪协调

Status: ready-for-agent
Execution: released-isolated-verified-production-approved-chain-unverified

## What to build

真实批准及正式编码回填驱动符合前置的准备期工单进入待调试，关联与施工结束、回填任意顺序均可靠，执行接口不能绕过。

## Blocked by

None (can start immediately).

- [x] 当前实例、逐目标批准回填与正式编码一致才就绪。
- [x] 关联/施工完成/回填统一判断，失败补偿及重复幂等。
- [x] 不覆盖已开始、已提交、终态、角色或资料。
- [x] 真实服务覆盖缺值/冲突/多目标/施工前置/并发/权限与旧实例。

## Release evidence

审批与ParkCode调试就绪规则已上线，release7719823211127720892 finished @f01edfd，error_logs=[]。全部关联子系统具备当前APPROVED实例成功回填且与正式Base编码一致，施工等前置满足后，未开始任务进入待调试；关联未就绪显示待审批及编码回填。关联、施工结束、回填及周期补偿使用统一判断，PC/H5列表/筛选/详情保持一致，执行接口复核门禁。旧实例、空码、冲突或部分失败不放行；已有执行、已提交及终态保留，不重置角色和资料。真实服务隔离成功/失败/幂等及实际React DOM、双端类型/lint/构建和相关回归通过。生产真实批准到Base写入再推进链因授权申请0条未实测，生产只读结果独立登记。
