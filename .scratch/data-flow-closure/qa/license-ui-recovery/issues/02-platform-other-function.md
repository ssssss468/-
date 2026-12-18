# 02: 平台功能选择与其他功能一致校验

Status: ready-for-agent
Execution: controlled-ui-passed

**What to build:** 平台申请允许申请人选择申请功能或填写其他申请功能。页面校验应与共享提交校验一致，避免只填写其他功能被错误阻塞。

**Blocked by:** None。服务单位、审批scope及开通契约仍独立阻塞真实提交。

- [x] 两项均空时阻塞，并提示选择功能或填写其他功能。
- [x] 仅填写其他功能时不显示申请功能缺失错误。
- [x] 选择申请功能仍有效，清空其他功能时自动重新校验。
- [x] 实际页面DOM重测，服务单位真实门槛保留且submit为0。

## Evidence

2026-12-16 round09：平台类型仅填写“受控补充功能”，实际Form仍提示“请选择申请功能”，共享licenseSubmissionError已允许二选一。以原有业务规则修正Form校验，不修改后台门槛。
