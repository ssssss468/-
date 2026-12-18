# 艾服务外派工单接收接口与联调说明

艾服务管理售后工单流转。外派工单系统接收事件，登记外派、维护结算。派单、改派和取消在艾服务操作。双方通过外派记录 ID 关联，结算字段由外派系统维护。

## 接收接口

请提供一个可供艾服务后端访问的 HTTPS POST 地址，如 `https://your-domain.example/webhooks/aiservice/external-dispatch`。双方另行交换至少 32 字节的签名密钥。测试和正式接收地址、密钥分别配置。

| 请求头 | 用途 |
| --- | --- |
| `Content-Type` | `application/json; charset=utf-8` |
| `X-Aiservice-Event-Id` | 与请求体 `eventId` 一致 |
| `X-Aiservice-Timestamp` | 当次发送时间，Unix 秒 |
| `X-Aiservice-Signature` | `sha256=` 加十六进制 HMAC 签名 |

验签时对 UTF-8 编码的 `请求头时间戳 + "."` 与收到的原始请求体字节拼接，计算 HMAC-SHA256，使用恒定时间比较，随后再解析 JSON。可检查发送时间与本机时间相差不超过五分钟。每次补发重新生成发送时间与签名，消息体和事件 ID 保持相同。请在持久化成功后五秒内返回 HTTP 200 或 204，重复事件也返回 2xx。

## 事件和字段

| `eventType` | 触发时机 | `dispatch.status` |
| --- | --- | --- |
| `external_dispatch.requested` | 申请外派提交，进入协调员待办 | `awaiting_coordination` |
| `external_dispatch.assigned` | 协调员首次确认服务商和上门人员 | `assigned` |
| `external_dispatch.reassigned` | 已外派工单重新交协调员，或确认更换人员／服务商 | `awaiting_coordination` 或 `assigned` |
| `external_dispatch.cancelled` | 确认取消外派，或取消预约后改走远程办结 | `cancelled` |
| `external_dispatch.completed` | 外派上门处理提交办结 | `completed` |

普通内部转派不产生外派记录。已有外派记录在同服务商下改派执行人会更新该外派记录。仅取消或更改上门预约时，外派记录仍有效。取消后重新申请生成新的外派记录 ID。

| 字段 | 类型与含义 |
| --- | --- |
| `schemaVersion` | 整数，当前为 `1` |
| `eventId`、`eventType` | 字符串，事件唯一 ID 和类型 |
| `occurredAt` | 字符串，业务操作时间，ISO 8601 UTC |
| `workOrder.id`、`workOrder.number` | 字符串，售后工单 ID 和工单号 |
| `workOrder.projectId`、`workOrder.projectName` | 字符串，项目档案 ID 和项目名称 |
| `dispatch.id`、`dispatch.version` | 外派记录 ID（字符串）及记录版本（递增整数） |
| `dispatch.status` | 字符串，取值见事件表 |
| `dispatch.requestedBy`、`dispatch.coordinator` | 申请人、协调员，每项包含字符串 `id` 和 `name` |
| `dispatch.provider`、`dispatch.assignee` | 外派服务商、上门执行人，每项为 `{id, name}` 或 `null` |
| `dispatch.requestedAt`、`dispatch.assignedAt`、`dispatch.cancelledAt`、`dispatch.completedAt` | 对应节点时间，ISO 8601 UTC。申请时间始终有值，其余时间可为 `null` |
| `resolution` | 办结时为 `{cause, solution}`，分别对应问题原因和解决方式。其他事件中为 `null` |

派单事件示例，ID 为演示值。

```json
{
  "schemaVersion": 1,
  "eventId": "f647e939-b83d-4215-87b0-228a3764f28e",
  "eventType": "external_dispatch.assigned",
  "occurredAt": "2026-12-14T03:00:00.000Z",
  "workOrder": {
    "id": "work-order-id",
    "number": "AS-EXAMPLE",
    "projectId": "project-id",
    "projectName": "联调项目"
  },
  "dispatch": {
    "id": "9b68a187-cd42-4938-a032-fea74f75de64",
    "version": 2,
    "status": "assigned",
    "requestedAt": "2026-12-14T02:55:00.000Z",
    "requestedBy": {"id": "requester-id", "name": "外派申请人"},
    "coordinator": {"id": "coordinator-id", "name": "外派协调员"},
    "provider": {"id": "provider-id", "name": "联调服务商"},
    "assignee": {"id": "assignee-id", "name": "上门执行人"},
    "assignedAt": "2026-12-14T03:00:00.000Z",
    "cancelledAt": null,
    "completedAt": null
  },
  "resolution": null
}
```

## 登记和联调

1. 用 `eventId` 去重，用 `dispatch.id` 新增或更新外派登记。只有较新版本可以更新登记状态和派单信息。保存事件及最新登记后响应 2xx，避免重复结算及旧消息覆盖新状态。
2. 接收方保留自己的结算金额、结算状态等字段。收到 `completed` 后可进入本地待结算流程。收到 `cancelled` 后按本地规则处理已产生的费用。历史外派需要单独约定是否补录。
3. 艾服务保存工单时将事件一并写入待投递记录。超时、网络异常或非 2xx 时自动补发，首次等待约 30 秒，逐步延长至最多约 30 分钟，实际还会受到补发扫描时间影响。同一工单按事件生成顺序投递。
4. 联调先走「申请外派 → 确认派单 → 改派 → 上门办结」，再开另一单走「申请外派 → 取消」。核对外派记录状态、版本、服务商、执行人和办结结果。
5. 让接收接口对一次有效请求临时返回 503，再恢复 2xx。核对两次请求的 `eventId` 和请求体一致，仅登记一次。补测验签错误、重复事件、旧版本晚到和取消后再申请。

艾服务端配置为 `AISERVICE_EXTERNAL_DISPATCH_WEBHOOK_URL` 和 `AISERVICE_EXTERNAL_DISPATCH_WEBHOOK_SECRET`。接收方开好接口后，请回传接收地址和联调联系人。密钥通过双方约定的安全渠道交接。
