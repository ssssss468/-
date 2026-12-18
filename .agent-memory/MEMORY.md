# 项目记忆

## 飞书应用读 Base 报 91403 Forbidden

- 现象：用应用 app_id/app_secret 换 tenant_access_token 成功（code=0），但调 bitable/v1/apps/{token} 返回 91403 Forbidden
- 根因：应用未被加为该 Base 的协作者（与应用 scope、token 无关）；drive +member-list 里看不到应用成员
- 修复：`lark-cli drive +member-add --token <base_token> --type bitable --member-type appid --member-id <cli_xxx> --perm view --as user --yes`，授权后需重新验证；注意 --member-type 支持 appid（多数文档只提 openid/email）

## 本项目飞书环境约定

- 应用凭证走应用环境变量：LARK_APP_ID / LARK_APP_SECRET（dev 已配置）；改完必须跑 `.agent/skills/lark-apps-ops/scripts/env-apply.sh KEY` 让预览进程重启生效，只写 +env-set 不生效
- 目标 Base：艾服务｜项目与服务基础档案，token `BmOzb7BCTaqLOosyCTecMi2Enkh`（飞书域名 akeparking.feishu.cn）；同名 Base 有多份，以 token 为准不要凭标题猜
- 线上（online）环境变量未配置，需要时单独 +env-set --environment online --yes

## 内部调试人员被误判为外部服务商，调试准备补齐通知被取消

- 现象：转派调试服务商后 queueResend/转派链路入队的 debug-info 补齐提醒直接 state=cancelled，调试服务商和项目负责人都收不到飞书推送
- 根因：`isExternalDebugStaff` 用 `!!providerId` 判外部，但内部员工档案（142 名在岗 internal_engineer）全部挂内部公司主体「艾科智泊」d186c797 的 provider_id，一律被误判为外部
- 修复：外部判定只认 `staffType === 'provider_engineer'`（server/modules/delivery/debug-preparation.ts）；provider_engineer 档案才是外部服务商联系人。判定同时影响转派后补齐通知目标人（外部→项目负责人代填）与项目/子系统关联授权路径

## 外部调试服务商（含协助调试）准备未齐时补齐卡片误发施工群

- 现象：协助调试选了未绑定飞书的外部服务商（provider_engineer、platformUserId 为空），「请补齐调试准备信息」卡片发到施工派单群而非项目负责人
- 根因：debug-task-notification.service.ts send() 的 `!person.platformUserId` 分支未区分外部人员，直接走 providerAssignmentGroup 群卡
- 修复：该分支外部人员改走 redirectToPreparation；preparationTargetId 增加 job staffId 判定（外部含协助→projectManagerStaffId），debug-info 校验同时识别 assistDebugStaffId 为外部时目标为项目负责人

## 子系统 Base 表与模块约定

- 子系统管理唯一来源：艾服务 Base `BmOzb7BCTaqLOosyCTecMi2Enkh` / 子系统表 `tbloAMJfYOKuXrxI`；应用通过 LARK_APP_ID 凭证调用 callLarkJson 读写（lark-cli 用户身份对这份 Base 报 91403）
- 2026-12-18 新增字段：子系统名称、服务地址、经度、纬度、创建时间、创建人、删除标记；列表过滤 演示数据=false 且 删除标记=false
- 飞书应用缺少 `base:record:delete` 权限：物理删除报 scope_missing，deleteOfficialSubsystem 降级写 删除标记=true 隐藏；开通权限后自动物理删除
- 开发库子系统编号流水与正式 Base 历史编号（最大 SYS-202612-020367）会冲突：已把 dev dly_sys_param 的 subsystem-number-sequence:v1 对齐到 20367，create 服务另有编号占用检查与顺延

## 调试执行审核链路（外部调试服务商）

- 触发时机：外部人员（provider_engineer/provider_dispatcher/dealer_service）提交回单→客户扫码评价→status=pending_internal_acceptance→推「调试工单待审核」群卡到调试审核群；内部调试 reviewRequired=false 直接进验收
- 审核页 /delivery/debugging-review/:id 与施工审核页同构：state.reviewAt+reviewHistory 记录审核时间与变更；审核不通过→回 pending_debugging 并私发「整改」卡片给调试服务商（enqueue reject，含 reviewNote）
- 审核通知队列前缀 debugging-review-notice:（sysParam），群配置走 ReviewChatConfigService.resolve().debugging
