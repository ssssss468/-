# 调试准备状态页面开发验证

2026-12-16。票02已实现，未提交或发布。

## 变化

新增pending_debug_approval标签“待审批及编码回填”，纳入工单状态、节点状态机、PC列表/节点筛选、H5进度筛选、历史移动列表及建单详情标签。新状态不可直接start，关联后须批准及正式回填再就绪。

实际DebuggingExecutionPanel显示服务端等待原因，保留预约和关联能力，开始出发、签到及现场资料操作受readiness约束。未就绪时周期刷新并可手动刷新，刷新不覆盖dirty草稿。readiness.preserved为true时保留已开始执行历史，状态回填不锁死既有现场记录。PC轨迹/审核复用同一组件。

共享契约DebuggingReadiness为ready/reasons/preserved，服务端实际DebugReadiness包含这些属性，与UI结构兼容。后端于同树DebuggingExecutionService返回readiness，并使用同源判定阻止接口绕过，UI不单独推断批准成功。

## 已运行

- node --test tests/debug-readiness-display.test.cjs，2项通过，覆盖状态、推导/筛选、状态机和ready/blocked/preserved/旧响应。
- 客户端类型检查通过。
- 修改shared及client的Oxlint通过。
- git diff --check通过。
- 实际React夹具构建成功，已启动127.0.0.1:5278。平台API和文档为隔离边界，定位与上传明确拒绝，不能冒充生产。

## 主会话DOM接力

服务由本子代理启动，session79556，保持监听5278，主会话不必重复启动。ui/journey.mjs可直接通过ego nodejs导入，覆盖未批准、回填失败、多目标部分成功、ready、施工前置、历史已开始、390宽、只读和零写入，并将结果保存browser-results.json。该脚本尚未由本子代理运行，真实DOM结果由主会话执行后登记。

夹具作用域是debug-approval-readiness。全部操作可用DOM evaluate和协议完成，无系统鼠标、焦点或键盘输入。
