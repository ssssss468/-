# 服务商转派选项与通知状态验证

2026-12-17，基于ais-home-account树。

- 生产读回确认SC-202612-063协助调试选中档案`03a56706-ec50-4b0d-89ff-895a2f5977f2`无platformUserId，日志重复“协助调试服务商飞书账号未绑定，个人通知待重试”；同名`7de5fd46-6ec9-4bd2-87cd-642a8056a1cc`绑定当前用户。
- 施工服务商选项自动串行取`providers?page=N`至hasMore=false；服务商联系人自动取`provider-staff?page=N`。调试内部与协助保持服务端全量数组。
- 无飞书绑定/不可通知人员禁用，显示具体原因；选项名称与选中值可见；施工本地边界3页加载通过。
- 实际组件四组下拉断言：各含72项（请选择+71人）、无账号项aria-disabled=true、施工/调试/协助选中值正确。
- 前端类型检查与改动文件Oxlint通过；未提交前继续跑服务回归和构建。

## 补充售后转派前置状态

- listStaffOptions返回platformUserId；手机工单转派和PC转派对未绑定人员禁用并提示无法接收通知。
- 32项转派/通知相关回归通过；双端类型、全仓Oxlint、Nest221与Vite通过。

## 发布与生产回读

- release7720206667674488064 @82e5f8e finished、error_logs=[]。
- release7720208318622829813 @f092343 finished、error_logs=[]。
- 正式HTML指向f092343，bundle含服务商分页、自动取页、platformUserId和未绑定提示。
- SC-202612-063只读确认：调试本人已绑定，协助同名档案未绑定；通知日志为绑定缺失待重试，非通知链路丢失。
