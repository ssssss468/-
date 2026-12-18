# 02 PC与H5调试准备状态展示

Status: ready-for-agent
Execution: released-isolated-verified-production-approved-chain-unverified

## What to build

PC/H5列表、筛选、详情及调试任务显示统一准备状态和等待原因，审批及正式回填成功后显示待调试。

## Blocked by

None (can start immediately), integrate with 01 before verification.

- [x] 新状态标签与筛选、PC/H5摘要一致。
- [x] 调试页显示具体阻塞原因且保留原权限和草稿。
- [x] 待调试、待施工、未关联、未批准、回填失败、只读及历史已开始分支回归。

## Release evidence

审批与ParkCode调试就绪规则已上线，release7719823211127720892 finished @f01edfd，error_logs=[]。全部关联子系统具备当前APPROVED实例成功回填且与正式Base编码一致，施工等前置满足后，未开始任务进入待调试；关联未就绪显示待审批及编码回填。关联、施工结束、回填及周期补偿使用统一判断，PC/H5列表/筛选/详情保持一致，执行接口复核门禁。旧实例、空码、冲突或部分失败不放行；已有执行、已提交及终态保留，不重置角色和资料。真实服务隔离成功/失败/幂等及实际React DOM、双端类型/lint/构建和相关回归通过。生产真实批准到Base写入再推进链因授权申请0条未实测，生产只读结果独立登记。
