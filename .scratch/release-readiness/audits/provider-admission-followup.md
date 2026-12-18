# 服务商准入镜像追加核查

2026-12-16 已确认新旧服务商视图的源数据有镜像关系，且准入显示不一致。

- `DeliveryDirectoryService.sync` 从 Base providers 读正式服务商并写入 SQL `serviceProvider`。`已准入` 被写成 `admitted`。
- 仍挂在正式路由上的 `/delivery/archives` 的 ProvidersSection 通过 archive API 读取 SQL 镜像，`archive.service.ts:305` 使用共享 `ADMISSION_STATUSES` 校验。其合法值为 pending/approved/suspended/eliminated，因此 admitted 回退 pending，显示“待审核”。
- `listProviders` 和 `listProviderOptions` 都使用 `mapProviderRow`，因此历史目录列表与候选对象均受显示影响。是否能被选中仍由 active 状态控制，不能据此扩大为已证实派单失败。
- 同一同步行的 `providerType: construction` 不在 `PROVIDER_TYPES` 的合法值中，显示会回退 construction_unit。正式 Base 没有施工服务商类型来源时不能自行推断类型。

建议在主会话的基础目录票中一并处理准入映射。新同步写 approved，并读取兼容既有 admitted，防止已有镜像在下一次同步前继续显示错误。暂停/淘汰等映射需先核对正式 Base 实际选项，未核对不要猜造。此报告仅追加审计，授权列表子代理尚未改 directory.service 或 archive.service，避免与主会话共享目录修复冲突。
