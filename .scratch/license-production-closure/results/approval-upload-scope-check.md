# 审批附件权限核对

2026-12-16。只核对官方文档和现有应用scope，没有上传虚构生产文件，没有创建审批实例。

飞书官方服务端《Approval overview》将审批文件上传列为POST /approval/openapi/v2/file/upload，要求tenant_access_token及Access Approval。官方集成方案将Access Approval（访问审批应用）对应到approval:approval:readonly；本应用当前tenant身份该scope已grant_status=1，另有approval:instance也已生效。本轮没有据此申请额外审批定义修改、评论或通讯录详情权限。

官方资料：

- `https://open.feishu.cn/document/server-docs/approval-v4/approval-overview`
- `https://open.feishu.cn/solutions/detail/leave_connector?lang=zh-CN`

权限文档核对不代替真实生产附件上传。隔离回归验证了multipart与真实附件code替换、所有权/元数据/字节和大小；真实有效授权文件、实际审批人办理及外部软件生效仍按实单证据验收。未以预检内部临时标识、妙搭URL或普通存储key冒充生产审批文件code。
