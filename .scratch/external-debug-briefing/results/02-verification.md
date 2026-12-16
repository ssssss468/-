# 02 独立DOM / HTTP / 通知联验

2026-12-16完成，补齐GET恢复后最终 **29/29场景通过，0失败**（原26项全部重跑及新增3项）。执行结果：`02-dom-http.json`；可复跑入口：`../qa/build.mjs`、`../qa/server.cjs`、`../qa/run.cjs`。所有本代理写入均在 `qa/` 或 `results/02*`，未修改业务/服务测试、未提交发布。

## 核心链及证据

实际 `DebuggingTransferPage` 与规范Radix组件、正式CSS经Vite构建，由独立headless Edge执行DOM事件；SDK axios边界接loopback HTTP后，调用01导出的真实fixture中的 `DebuggingTransferService`、`ProviderAssignmentService`、`DeliveryDirectoryService` 与 `DebugTaskNotificationService`。没有复制或重写这些服务。

人员及资料选择后真实POST同时写入 `debugStaffId`、handler、资料name/URL、revision2、日志、待办快照与个人通知outbox。实际通知服务构造群卡/个人卡，由隔离bot传输捕获；个人发送时数据库快照已是新人员及新资料，群卡含人员和交底共同回填说明。个人卡receiver为fixture映射，uuid≤50，按钮指向本工单正式 `/delivery/m/work/:id?category=debugging&task=debugging`，未实际访问该生产入口。

证据：`../qa/evidence/success-http-notification-persistence.json` 包含真实HTTP请求/响应、事务数据、outbox、日志、群卡与个人卡payload，以及发送时数据库快照。`completed-390.png`、`completed-reload-390.png` 显示完成及刷新后同一资料链接。

新人员接口实例化实际 `MobileWorkController.detail`，由实际 `mobileTasks` 判断其任务权限，再经实际 `mobileWorkInfo` 生成资料投影，HTTP响应交给实际 `WorkInfoDetails` React组件显示。`DeliveryFieldsService.get`聚合依赖被适配为从同一持久工单解析 `readDeliveryFieldValues`，没有按请求或预期值强制回传交底；身份、项目来源、调试状态和验收plannedTask依赖隔离。新人200/调试任务/同一name和URL均通过，旧人同一真实controller拒绝403且手机页面无资料链接。证据：结果JSON S05/S06及 `new-person-mobile-390.png`、`old-person-forbidden.png`。

## A01—A14 对照

| 矩阵 | 结论与证据 |
| --- | --- |
| A01 | 原权限/内部直派采用主会话及01的转派、角色、路由回归证据；本独立DOM套件未重复全量内部入口验收。 |
| A02 | S01/S03：真实下拉调试6条与正式目录一致，施工4条不混入；人员/资料缺项禁提交。 |
| A03 | S02：有效name/URL预填；同名伪链接与普通历史文本要求重选，不自动选首项。 |
| A04 | S04：真实HTTP一次提交共同回填，角色/handler、资料、revision、日志、待办快照与outbox一致。 |
| A05 | S09—S14：缺人/缺资料、施工目录、未知名、URL伪ID、额外客户端URL全部400且数据与消息零增量。 |
| A06 | S04/S08：完成刷新链接保留；随后工单资料变更不污染此前转派快照。 |
| A07 | S05/S06：真实MobileWorkController授权及mobileTasks/mobileWorkInfo/WorkInfoDetails读取；新人同单同链接200，旧人403。完整DeliveryFieldsService聚合、真实平台身份与现场执行命令不在本隔离联验范围。 |
| A08 | S04：实际通知服务构造和隔离send捕获；保存后个人卡同工单、准确收件人和执行入口。隔离sent不等于生产实收。 |
| A09 | S23：未绑定账号无个人send，完成页保留可转交执行URL，日志明确链接交接。 |
| A10 | S07/S15—S18/S22：重复、非成员读写、过期人员/版本、旧revision及提交409安全；无多卡/无成功误报。 |
| A11 | S19—S21：目录503、准入撤销400、待办CAS409完整回滚；输入保留。目录恢复后原输入重试成功且仅一张个人卡。 |
| A12 | S24-320/S24-390/S24-1280：三宽真实选择、共同回填、完成及DOM测量；整页无横向溢出，控件边界与高度可用，截图已检查。 |
| A13 | 主会话 `checks.json`：32项转派/角色/路由、交底来源、子系统来源、双端类型、lint、Nest/Vite通过；18身份回归采用主会话结果。本代理另构建2035模块QA页面并完成29场景。 |
| A14 | **未实测**：生产真实群卡/个人收卡、真实外部账号跨账号登录、飞书文件权限/打开、生产转派与现场办理。未触发生产群推送或业务写入。 |

## 补票03：GET故障恢复（S25—S27）

独立Spec复审指出原26项只覆盖POST中的目录读取失败，未覆盖页面GET恢复。本轮沿用原QA入口，对真实HTTP GET注入一次503；正常GET/POST仍进入原真实服务。新增350ms的QA HTTP延迟用于观察实际busy禁用，无业务服务语义改动，非生产故障或真实外部断网测试。

- **S25 首次GET失败**：同页显示错误与重新读取，不呈现旧doc；点击重新读取时按钮禁用，随后恢复真实pending表单；数据、日志、卡片与POST计数均不增加。证据：`S25-initial-get-failed.png`、`S25-same-page-recovered.png`、`S25-http-persistence.json`。
- **S26 填写后GET失败**：已选人员和资料后点击重新读取，GET中重读/两选择框/提交均禁用；503时隐藏旧doc与提交，恢复重读后人员与资料选择保留、可正常共同提交。仅一个POST、revision2、群卡一张和个人卡一张。正常提交只增加转派完成与个人通知发送两条日志。证据：`S26-selected-get-failed.png`、`S26-recovered-input-preserved.png`、`S26-http-persistence.json`。
- **S27 POST成功后GET失败**：POST过程中四类控件均禁用；POST200后GET503明确显示“本次回填已提交成功，结果回读失败”“无需重复提交”，没有回填提交按钮。重新读取后恢复同次资料快照，数据库、全部日志及卡片与失败时完全一致，仍只有一个POST和一张个人卡。证据：`S27-post-success-get-failed.png`、`S27-recovered-completed-snapshot.png`、`S27-http-persistence.json`。

新增两项首轮断言将正常提交日志增量误记为一条，实际真实服务分别记录转派完成与个人通知发送两条；按实际动作列表严格断言后完整重跑29项，不是放宽业务API或权限。以上文件均在 `../qa/evidence/`。最新页面源码及构建bundle SHA256、构建后源码一致性校验见结果JSON `sourceHashes`、`pageBuildSourceHash`、`pageBuildHashMatchesFinalSource`、`bundleHashes`。

## 隔离、输入保护与诊断

先读取ego-browser skill并运行v2.3.1完整当前说明。用户明确要求不干扰系统输入，本专项使用独立headless Edge协议验证；临时系统profile仅供本机loopback页面，不连接用户浏览器。仅CDP页面/DOM/Runtime/Emulation及截图，不调用系统鼠标、键盘或焦点控制；未保存生产cookies、tokens或平台登录身份。证据中的账号/群值均来自01测试fixture的隔离映射。

隔离数据库是复用fixture的进程内Drizzle谓词/事务/outbox存储，非生产SQL或跨进程耐久性测试。A1/A5目录、群成员与身份映射、SDK传输、bot发送传输、字段聚合依赖及调试/验收外围依赖均隔离；服务真实构造消息，不把隔离发送成功称为生产实收。

首次S05失败是QA导入不存在的 `debuggingStateSchema`；改为实际导出 `debuggingState` 后完整复跑26/26通过，未绕过controller或修改业务权限。首轮诊断截图可见 `S05-failure.*`，最终以S05通过结果及新人员截图为准。工具包缺少可选 `inspector.dev.css`，仅在QA构建中alias为空CSS，正式业务样式和组件保留。通知服务通过QA require hook从最新TS编译到内存，避免写共享dist；其余使用主会话已构建dist。源文件SHA256与运行浏览器版本见结果JSON。
