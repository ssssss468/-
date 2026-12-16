# 01 调试要求统一来源与执行

Status: ready-for-agent
Execution: implemented-and-verified

**What to build**

ERP和历史合同的需调试统一进入原线下流程，真实工单命令和任务均按统一语义办理。

**Blocked by**

None (can start immediately).

- [x] ERP 0映射需调试，1映射无需调试，Base旧线上/线下/需调试文本统一。
- [x] 历史remote在读取和输入时兼容为onsite，新写入不产生remote。
- [x] 需调试必须真实签到后填写、暂存和回单，支持到场更正、签退、再次签到和回程。
- [x] 无需调试跳过，旧提交、评价、审核和二维码不变，通知不因读取重复触发。
- [x] 真实服务回归覆盖来源、历史兼容、未签到拒绝及有效到访办理。
