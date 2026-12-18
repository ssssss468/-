# Backend contract

DebuggingDocument gains optional readiness object.

```
{ ready: boolean, reasons: string[], preserved: boolean, status: 'pending_subsystem' | 'pending_debug_approval' | 'pending_debugging', reason: string, targets: {id:string; ready:boolean; reason:string}[], protected: boolean }
```

GET may project waiting status while legacy pending_debugging has not reconciled. No writes in GET. Debugging commands enforce readiness for depart/sign/save/task/receipt/temporary on tasks with no previous actual execution. Appointment remains possible. Started/receipt/terminal keep status and existing execution rights.

Shared types/UI agent should use this contract. A standalone DebugReadinessModule is imported by ticket and subsystem modules, avoiding cross-module cycles. Approval callback reconciles only after processApproved transaction commits. Five-minute interval retries waiting preparation tasks.

外部共享契约已与UI保持ready/reasons/preserved一致，其余字段为额外诊断。14项真实服务专项、server类型与变更服务端Oxlint通过。服务端实现已稳定，可跑主会话集成全树验证。
