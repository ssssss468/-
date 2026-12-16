# 前端目录衔接协议

交付 agent 仅修改 LicenseCreateForm.tsx、LicenseApprovalFields.tsx、LicensePage.tsx；保留现有修改重提、request_id、原申请编号与授权结果。

- 延期：`extension_projects` 为正式 Base 选择所得对象数组，包含 `subsystem_id`、`subsystem_ref:{source:'base',id}`、`software_type`、`pro_name`、`related_project_name`、`park_code`。服务端再次解析，不信任快照。
- 云通道：GET `/software-licenses/cloud-channels`，参数 `subsystem_id`、`software_type`，响应 `{channels:[{id,name,code}],source,parkCode,fetchedAt}`；提交 `cloud_channel_ids:string[]`。
- 前端排除 `项目信息及车场编码`、`云车场通道明细` 的通用手填控件和 approval_fields；服务端须同样禁止旧 aliases 覆盖目录值。
- 延期选择对所有常规延期可见；云通道依据审批定义显示条件确定；重新编辑读取真实目录，失效已选项阻止提交并要求重新选择。
- 需要集成 DOM 验证：正式延期多选、禁止主项与重复、云通道重载/失败/改主项清空、原申请重提与编号复用、详情日期/功能/部门/明细以及授权结果。
