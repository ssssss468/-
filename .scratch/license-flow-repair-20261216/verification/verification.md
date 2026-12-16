# 授权办理真实 React 组件隔离 DOM 验收

执行日期为 2026-12-16，Asia/Shanghai。独立任务空间为 license-authorization-independent-20261216，已按要求完成并关闭。本次未修改生产源码、共享依赖、配置或真实业务数据，未创建申请或审批，也未提交发布。

结果为18项通过，详见 results.json。source-hashes.json 记录本次结束时真实组件及共用校验文件SHA256。

| 场景 | 实际浏览器操作及断言 | 结果 |
|---|---|---|
| 普通结果必填 | 由实际列表点击办理授权，未选文件即登记，看到请上传一份真实授权文件，内存保存次数仍0 | 通过 |
| 空文件 | 通过DOM文件输入发送0字节文件，看到不能上传0KB或空文件，存储上传次数仍0 | 通过 |
| 普通上传保存 | 对真实input派发File及change事件，实际上传组件调用SDK边界并完成HTTP文件上传，填写说明，登记结果 | 通过 |
| 普通重开 | 保存后列表刷新，办理入口消失，刷新浏览器后从查看打开，说明和下载链接保持，下载字节与上传内容相同 | 通过 |
| 平台未确认 | 未勾选直接确认已开通，看到确认提示，内存保存次数仍0 | 通过 |
| 平台确认保存 | 对真实checkbox派发DOM click，填写说明并保存，实际请求confirm_opened=true、无上传 | 通过 |
| 平台重开 | 刷新后查看显示平台开通记录及原说明 | 通过 |
| MQTT部分文件 | 两通道分别显示入口，仅入口一上传时登记，看到每个通道需要一份授权文件，保存次数仍0 | 通过 |
| MQTT完整文件 | 给出口二上传后登记，两通道各持有一份文件，通道ID及MAC仍与原申请对应 | 通过 |
| MQTT重开 | 保存并刷新后查看，两个通道的文件链接均显示 | 通过 |
| 已存结果详情 | 预置当前authorization_result结构，查看并刷新重开仍显示办理人、时间、说明和文件，查看不触发再次保存 | 通过 |

浏览器运行真实 LicensePage.tsx 默认导出，实际加载 LicenseAuthorizationForm.tsx、LicenseFileUpload.tsx、license-file-upload.ts、TicketAttachment.tsx，以及共用 licenseAuthorizationError。没有复制或替换这些组件、校验函数，也没有用简化HTML表单代替生产组件。Vite插件只替换 @lark-apaas SDK 模块边界，真实组件其余实现参与编译。文件名和文件内容明确为受控夹具，未生成或填入激活码。

SDK、HTTP服务、授权记录、完成状态、文件存储和操作者均在本机内存模拟。HTTP保存使用真实共用校验函数，但没有运行Nest controller、数据库事务、飞书审批同步、权限服务或Base回写。输入通过page.evaluate中的DOM事件和原生value setter完成，未使用page.click、fill、focus、系统鼠标、桌面输入或焦点切换。截图等待页面有限动画完成后获取。

截图使用Ant Design原样式和少量夹具布局CSS，未接入产品完整Tailwind主题，因此不作为生产视觉一致性验收。列表部分列在当前浏览器视口外，此次关注授权入口、办理弹窗和详情内容。截图已人工读取 normal-reopened.png，确认稳定弹窗和结果链接可见。

已有结果场景仅证明当前 authorization_result 结构的存量结果能展示和重开。未读取旧9527真实历史记录，也未证明旧 activation_code/channel_result/file_id 原始结构已迁移。生产真实文件有效性、真实平台开通、审批通过、申请权限和目标档案写回均未测试，18项通过不能称完整生产授权闭环已跑通。

可复跑文件如下。

- fixture.cjs 编译真实页面并启动127.0.0.1:18849内存服务。
- round-01.mjs 创建独立任务空间并打开本机夹具。
- run-dom.mjs 顺序执行四组场景，生成results.json及截图，每次场景先重置对应内存记录。
- finish.mjs 在独立新轮次关闭本任务空间。
- round-02.mjs 为首次观察授权弹窗的辅助脚本，不是完整复跑所需步骤。

在仓库根目录运行以下命令。fixture服务需在独立终端保持运行，完成后结束该服务进程。

```powershell
node .scratch/license-flow-repair-20261216/verification/fixture.cjs
```

```powershell
$ego='C:/Users/AZP-G0568/.local/share/ego/active_version_dir/ego-browser.exe'
& $ego skill
& $ego nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-license-repair/aiservice-src/.scratch/license-flow-repair-20261216/verification/round-01.mjs')"
& $ego nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-license-repair/aiservice-src/.scratch/license-flow-repair-20261216/verification/run-dom.mjs')"
& $ego nodejs -e "await import('file:///C:/Users/AZP-G0568/.codex/worktrees/ais-license-repair/aiservice-src/.scratch/license-flow-repair-20261216/verification/finish.mjs')"
```

截图为 normal-required.png、normal-reopened.png、platform-required.png、platform-reopened.png、mqtt-partial.png、mqtt-reopened.png、legacy-reopened.png。所有文件都位于本报告目录。
