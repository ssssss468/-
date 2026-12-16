# 03 就绪规则全链联验与发布

Status: ready-for-agent
Execution: released-isolated-verified-production-approved-chain-unverified

## What to build

实际服务及页面验证批准回填到待调试的链路，保留最新生产增量并记录实际验证边界。

## Blocked by

- 01 审批回填调试就绪协调。
- 02 PC与H5调试准备状态展示。

- [x] 完整成功、失败、反向顺序和幂等回归通过。
- [x] 实际DOM及工程检查通过。
- [x] 最新生产增量、发布状态、资源及真实接口回读可核对。
- [x] 更新基线/交接/外部HTML，生产未测保留。

## Release evidence

审批与ParkCode调试就绪规则已上线，release7719823211127720892 finished @f01edfd，error_logs=[]。全部关联子系统具备当前APPROVED实例成功回填且与正式Base编码一致，施工等前置满足后，未开始任务进入待调试；关联未就绪显示待审批及编码回填。关联、施工结束、回填及周期补偿使用统一判断，PC/H5列表/筛选/详情保持一致，执行接口复核门禁。旧实例、空码、冲突或部分失败不放行；已有执行、已提交及终态保留，不重置角色和资料。真实服务隔离成功/失败/幂等及实际React DOM、双端类型/lint/构建和相关回归通过。生产真实批准到Base写入再推进链因授权申请0条未实测，生产只读结果独立登记。
