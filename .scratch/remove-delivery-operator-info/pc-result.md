# 票 01 开发结果

2026-12-15，在主会话指定的独立工作区完成。开发基点为 1c4718f。源码改动未提交，由主会话统一审查、提交和集成。

## 改动范围

- PC 新建弹窗移除「运营方/使用方信息」输入项，并清理仅用于该输入项的类型成员。
- PC 工单详情移除该字段的编辑控件与只读回显。
- 项目关联页移除该字段展示和未使用的局部响应类型属性。服务端实际响应仍兼容旧调用方。
- 服务商确认的整单查看详情移除该字段行。
- 当前交付字段目录移除「运营方/使用方」和「运营方/使用方联系方式」收集口径。联系方式已在上一轮发布移除，此处按主会话指示一并校正遗留的现行目录描述。

## 改动文件

- client/src/delivery/legacy/pages/tickets/DeliveryCreateDialog.tsx
- client/src/delivery/legacy/pages/ticket-detail/DeliveryFieldsPanel.tsx
- client/src/delivery/ProjectAssociationPage.tsx
- client/src/delivery/ProviderAssignmentDetails.tsx
- shared/delivery-source/delivery-field-catalog.ts

## 验证结果

- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json` 通过，退出码 0。
- `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json` 通过，退出码 0。
- `node node_modules/oxlint/bin/oxlint . --quiet` 通过，退出码 0。
- `git diff --check` 通过。
- 临时运行真实 react-hook-form 的 `createFormControl`，使用页面相同的 Zod resolver 和完整默认值，只注册及更改车场联系人。提交后断言历史 `operatorInfo` 原值仍存在，且联系人改动生效。通过。
- 提交结果再经过现有服务端共享 schema 解析，断言历史值仍存在，并调用实际 `describeDeliveryChanges`，确认日志包含联系人变化，未出现运营方信息的虚假变更。通过。
- 验证共享 schema 在缺省该字段时返回空串，旧调用方仍可传入历史有效文本。通过。

依赖通过工作区内 node_modules junction 复用主仓库安装。当前 shell 的 npm 未加入 PATH，验证直接运行各 npm script 对应的 Node 命令。

## 旧值保存路径

详情表单的 defaultValues 展开完整 document.values，未启用 shouldUnregister。移除输入控件后，未注册的 operatorInfo 仍作为默认值参与 handleSubmit。saveDeliveryFields 发送完整 values，服务端按同一共享 schema 解析后保存 deliveryFields，日志比较 before/after 时该字段相等。因此普通编辑不会触发清空或虚假日志。

共享 schema、服务端保存、版本控制及日志实现均沿用现有行为，旧调用方和历史操作日志继续兼容。

## 验证边界

本子会话完成源码、类型、lint 和真实表单库与共享校验的提交验证。PC 浏览器页面、真实数据库保存、项目关联与服务商确认的页面运行验证由主会话集成验收。没有提交、合并或发布。
