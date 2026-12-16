# 执行工单入口403修复独立DOM验收

2026-12-16，Asia/Shanghai。结论：当前应用HTTP边界修复通过真实React任务页及共用施工、调试、验收组件的隔离用户DOM验收。未修改产品代码、未生产写入、未发卡、未使用系统鼠标或系统键盘。

## 验证接缝

编译真实MyWorkPage、WorkInfoDetails、ConstructionExecutionPanel、DebuggingExecutionPanel、AcceptanceExecutionPanel以及主会话新增的backend-http-errors。身份、文件SDK与服务器在明确隔离边界替换；HTTP使用真实axios实例，其adapter故意将403等错误返回为fulfilled response，精确复现当前SDK403降级行为；实际installBackendErrorHandling安装实际requireSuccessfulResponse。不是手写错误态页面。

主入口index在createRoot前注册同一个SDK axios单例拦截器，正常响应保持原对象，错误保留后端中文原因、status和response。

## 用户行为与结果

| 行为 | 结果 |
|---|---|
| 原卡片样式地址直接进入任务详情，HTTP403 | 显示“未获分配本工单任务”、返回我的工单和重新加载，无全页崩溃 |
| 来源恢复后点击真实“重新加载” | 同一页面请求第二次200，展示工单详情，未产生renderError |
| 本人200列表 | 展示隔离工单、调试任务及“待施工完成后办理” |
| 从真实列表点击“查看详情” | 实际React Router跳转详情，保存的工单、角色姓名可读 |
| 404/500读取 | 分别显示工单不存在、服务暂不可用及重新加载；未误当成Work |
| 实际施工执行组件403 | 显示后端中文原因与重试，无renderError |
| 实际调试执行组件403 | 显示后端中文原因与重试，无renderError |
| 实际验收执行组件403 | 显示后端中文原因，无renderError |
| 实际验收备注填写、点击暂存，POST403 | 实际mutation拒绝，显示后端原因；无success toast，未进入成功回调 |
| 同一真实任务页关闭新增HTTP修复，收到同一403 | 稳定复现Cannot read properties of undefined (reading 'filter')，证明原故障及修复关联 |

实际9种响应状态矩阵：200/201/204保持原对象；400/403/404/409/500/503抛出AxiosError，status、response和中文原因保持。另一个实际axios POST403成功路径不可达。共10项通过。

## 共用页面核查

共有48个原SDK使用文件，新增边界模块自身另算1个。保护范围包括PC/H5工单读写与创建、服务商确认、项目关联、施工/调试审核、协助派单/转派、本人任务与旧入口、施工/调试/验收执行、子系统关联、软件授权创建/结果/附件、人员绑定、项目和档案API、服务中心与权限页。统一恢复失败语义，无需逐页复制403判断。

现存主动status===403检查保留。其后端response中文错误信息由共同错误提取器展示；本轮未对业务权限放宽或给管理员冒充本人。旧MTicket入口中的mobile-work探测catch现在会在403正确走既有fallback，不会因fulfilled403误跳入本人任务。

本轮只对上表真实组件逐项DOM验证，不将其扩写为48个页面全业务流程通过。未覆盖真实生产修复、飞书实收、施工提交、调试完成或客户验收。

## 证据与复跑

- http-dom-verification.json：10条真实DOM路径、可见文案、HTTP调用及renderErrors。
- http-matrix.json：10项HTTP边界断言、6个实际源文件SHA256。
- http-fixture.cjs：构建并启动隔离真实组件；node .scratch/debug-card-identity/results/http-fixture.cjs，127.0.0.1:5186。
- qa-browser-01.mjs、qa-browser-02.mjs、qa-browser-03.mjs：ego当前版本脚本，以DOM click/input/change完成操作。
- 最后通过qa-browser-finish.mjs关闭本子代理task space，未操作主会话task space。

验收中一次断言把页面静态提示“提交成功后标记完成”误当成成功提示，已改为检查实际sonner success toast并重跑通过；这不是产品失败。
