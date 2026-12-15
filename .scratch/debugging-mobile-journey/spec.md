# 调试任务手机端办理路径与节点反馈

Status: ready-for-agent

## Problem Statement

调试人员在施工阶段已收到个人调试任务，但打开 030 演示单时看不到签到按钮。当前页面仅显示只读及“待关联子系统”，没有说明施工未完成才是真正的办理前置条件。进入调试阶段后，预约、关联、出发和拍照签到的操作分散在不同位置，用户难以判断下一步。后续“签退”进度把暂存签退和回程打卡混作一个完成标记，回单与客户评价的等待状态也不够清楚。

## Solution

保持调试任务提前可见和现有服务端办理权限。手机端明确显示当前工单节点、不能办理的原因及后续可办理时机。现场调试页在签到步骤说明预约、子系统关联、出发、拍照签到的顺序，并给出当前可执行的主操作。后三项调试任务、回单、客户评价、暂存签退和回程打卡按实际状态显示下一步及完成状态。提交结果通过刷新回读确认。远程调试保留无签到、无签退的分支。

## User Stories

1. As a 调试人员, I want to see my task before施工结束, so that I can prepare for upcoming work.
2. As a 调试人员, I want a clear explanation that the construction node is still active, so that I do not search for a missing sign-in button.
3. As a 调试人员, I want the list progress and execution status to agree, so that I know when I can act.
4. As a 调试人员, I want the task to become actionable after the flow reaches debugging, so that I can proceed without a different entry link.
5. As a 协助调试人员, I want a clear view-only reason, so that I do not expect to submit on behalf of the assignee.
6. As a 现场调试人员, I want to see the required steps before sign-in, so that I can prepare the appointment, subsystem association and photo.
7. As a 现场调试人员, I want the current next action to be obvious, so that I can complete appointment, departure and sign-in in sequence.
8. As a 现场调试人员, I want a missing subsystem or incomplete archive explained at the point of action, so that I know who can fix it.
9. As a 现场调试人员, I want a saved sign-in to show time, address and photo after refresh, so that I can trust the record.
10. As a 现场调试人员, I want to correct a pre-submission arrival time with history retained, so that the visit remains auditable.
11. As a 现场调试人员, I want a temporary sign-out followed by a new departure and sign-in, so that multiple visits are recorded separately.
12. As a 远程调试人员, I want to proceed directly to service tasks without on-site actions, so that irrelevant controls do not block me.
13. As a 调试人员, I want inspection, device debugging and training to show missing items and the next action, so that I can complete them one by one.
14. As a 调试人员, I want saved progress and completed tasks to remain distinct, so that I know whether I can submit the receipt.
15. As a 调试人员, I want to see that customer feedback requires receipt submission and customer scanning, so that I do not look for an internal completion button.
16. As a 调试人员, I want temporary sign-out and return punch displayed separately, so that a completed visit is not mistaken for return to base.
17. As a 调试人员, I want failed commands to retain my draft and explain what to retry, so that I do not lose work.
18. As a 审核人员, I want the existing submitted records and review controls preserved, so that mobile guidance does not alter approval.

## Implementation Decisions

- Use the existing mobile task, debugging execution document and command contract. Add a precise read-only reason or derive it from the actual current node without granting early command access.
- Keep early visibility of the assigned debugging task. Do not synthesize an actionable “待关联子系统” state while the construction node is active.
- Show prerequisites near the sign-in action and keep server validation authoritative. Appointment and subsystem association can retain their existing controls.
- Keep original sign-in timestamps, photo, coordinates and arrival correction history. Do not change workflow transitions or notification recipients.
- Distinguish visit sign-out from post-receipt return punch in navigation and status text. The existing customer QR submission remains the completion path.
- Use existing canonical UI components and the mobile layout conventions. Protect unsaved drafts and repeat submissions.

## Testing Decisions

- Verify at the highest existing seam through mobile page interaction and real command responses, followed by refresh and server readback. Static rendering alone is insufficient.
- Cover assigned personnel on a construction-stage ticket, an actionable on-site debugging ticket, an assistant read-only view and a remote debugging ticket.
- Exercise appointment, subsystem association, departure, photo sign-in, arrival correction, inspection, device debugging, training, save, task completion, receipt, customer scan, temporary sign-out, another visit and return punch where the test state permits.
- Reuse existing command and mobile rendering checks for focused regression assertions. Assert visible actions and persisted outcomes rather than component internals.
- Browser automation must use DOM or protocol operations that do not move the system mouse, steal focus or send input to the user's active window.
- Record each production step separately from isolated simulation. A blocked upstream transition or unavailable customer identity must be reported as untested, never counted as passed.

## Out of Scope

- Advancing 030 through construction approval merely to expose debugging.
- Replacing the customer QR workflow, adding business-system sync or changing reviewer authority.
- Changing the associated subsystem archive source or weakening photo and document validation.

## Further Notes

Production read-only API inspection found 030 at `pending_construction`, with debugging `canEdit=false`, no appointment, departure or visit. The current service rejects debugging commands until `currentNode=debugging`. Existing debugging-node alignment and H5 field interaction work already implemented task fields and arrival correction. These tickets cover the remaining mobile journey and its end-to-end acceptance.

During isolated mobile interaction, changing the subsystem checkbox caused multiple old association panels to remain in the DOM. The follow-up ticket 04 covers this newly observed defect. Its browser acceptance checks the actual panel count after selection, save and refresh.
