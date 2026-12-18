# 截图外层入口定位

2026年12月16日，只读查验文件、构建脚本和本地监听进程。未操作浏览器、系统鼠标、窗口焦点或桌面输入，未修改原型及他人源代码。

## 已定位到与截图同时匹配的文件

`C:/Users/AZP-G0568/Documents/Codex/2026-12-01/https-akeparking-feishu-cn-wiki-xlccwoee6imfurkut1sca1skn7j/outputs/aiservice-construction-h5-flow.html`

该文件115309字节，查验时最后修改时间为2026年12月15日16时31分01秒。SHA256为`391DFAE4EE9ED3DB0359067D14FEA974C6CDBCFCFD10EC3D277A6B005D48FDFB`。

- 第34行同时含“体验 H5”“流程与职责”“字段与来源”，以及aicomUser用户栏。
- 第35行同时含“评审场景（仅此原型）”“以下开关模拟后台合同及清单结果，不是施工人员勾选业务要求。”“已解析清单（示例）”及模拟定位开关，文字与截图一致。
- 第330行最终render覆写将手机容器替换为实际生产应用的评审iframe，目标为`https://m9odojouw5.feishuapp.com/app/app_17jva2s4uvj/delivery/m/review?scene=<场景>&role=<worker或trainer>`。
- 此render从调试要求、验收要求及清单开关组合评审场景，从浏览器briefing-preview-role读取替代角色。它不会默认加载正式本人任务列表。
- 内部iframe已经读取线上评审工单，所以截图有“管理员评审 · PC测试工单”。外层存在本地演示开关不代表内嵌是静态假列表，两层身份和数据范围不同。

该文件可用本地文件入口打开。未读取用户浏览器地址栏或历史，因此无法确认用户截图当时使用的是file协议、某个静态服务器地址还是另一份复制件。不将定位到源文件等同于已证明截图的实时URL。

## 用户1111来自本地演示登录

同一文件第98行将DEMO_LOGIN_API设为空字符串。

- knownUser按手机号末四位生成`用户`加尾号。输入11111111111会生成“用户1111”。
- maskPhone生成前三位、四个星号和末四位，即截图的111****1111。
- 演示验证码由本地随机函数生成，验证通过后把用户写入localStorage键aiservice-h5-session-v1。
- 飞书环境分支也在本地生成“飞书用户（演示）”，注释明确要求后续接真实免登接口。
- 外层身份不会自动成为内嵌妙搭应用的平台人员身份。正式iframe权限取决于生产域实际登录会话，不能按外层用户1111判断其生产账号。

## 生成源与可能恢复旧入口的脚本

主生成入口为同一旧文档目录下的`work/build-construction-h5.cjs`。

其模板为`work/construction-h5.template.html`，脚本为`work/construction-h5.js`。生成后还调用`D:/chatgpt数据/build-debug-copy.cjs`，随后注入以下文件。

- `D:/chatgpt数据/briefing-preview.js`
- `D:/chatgpt数据/my-work-preview-v2.js`
- `D:/chatgpt数据/review-links-only.js`

其中review-links-only.js会将iframe指向正式应用的`/delivery/m/review`。只改输出HTML会面临下次生成又回到评审入口的问题。

`D:/chatgpt数据/review-live-link.js`还含历史应用app_17h00q28ktg的评审入口，当前最终HTML尾部已经使用app_17jva2s4uvj，不能重新注入历史应用片段。

曾有`D:/chatgpt数据/remove-prototype-sms-login.cjs`用于移除本地登录，但当前查验输出仍保留登录代码，不能按该脚本文件存在就认定登录层已经移除。

## 本地需求记忆交叉核对

工作区`.workbuddy/memory/2026-12-11.md`第38—43行记载用户当时指向这个输出文件，并要求只保留已上线H5。这是历史上下文线索，当前实现仍应以2026年12月16日用户真正打通要求、现行总基线及新规格为准。

## 建议主会话纳入01票

将该用户仍可能打开的输出入口收口到正式生产H5，默认指向`/delivery/m`。给有管理权限的用户提供`/delivery/m/home`入口，生产页自行鉴权。

外层不再使用本地演示手机号、随机验证码、模拟飞书用户冒充正式登录。若保留评审，清楚标识为管理员样例预览，以显式入口打开，不能作为“体验H5”的默认业务列表。

同步修正输出文件与会重新注入评审链接的生成步骤，避免重新生成后复发。线上正式页面和数据修改应继续在当前独立Git工作树开发，本地旧文档目录只承接这份薄入口的导向调整。

此项由主会话决定具体呈现与实施。当前子任务只读定位，无文件修复、发布或业务写入。

## 主会话授权后的实际修改

随后主会话明确授权收口外层入口，已修改定位到的输出HTML及其主生成脚本，新增live-h5-entry.template.html作为生成源。仅这些明确路径被改动，旧模板、施工脚本、调试模块及其他输出保持原样。

- 体验H5默认iframe为正式`/delivery/m`，提供单独打开本人任务、管理建单与已提交工单、评审样例三个真实链接。
- 外层不再渲染模拟账号、验证码、模拟飞书身份、合同/清单/定位开关。
- 评审样例只作为显式管理员入口，不作为默认iframe。
- 原有“流程与职责”“字段与来源”两段说明的原文保留，增加共同的历史归档说明。旧脚本生成的清单映射表已经固化为静态表格，避免移除原型脚本后说明表变空。
- 生成脚本改为读取新的正式入口模板，不再调用旧build-debug-copy及briefing/my-work/review-links-only注入链。没有改动这些历史脚本，也没有重跑旧整包生成。
- 生成脚本支持`--output`指定临时输出，内部校验正式默认入口、唯一正式应用ID、无本地模拟身份和脚本语法。

精确原始备份位于同目录outer-entry-backup，含修改前的aiservice-construction-h5-flow.before.html及build-construction-h5.before.cjs，没有读取或保存浏览器登录缓存。

当前可归档源副本位于outer-entry-source，包含新的live-h5-entry.template.html与build-construction-h5.cjs。实际生效文件仍位于本报告定位的旧文档目录。这些源副本供主会话显式加入当前仓库留档，不需要提交旧原型备份。

静态验证11项全部通过，临时输出与实际输出逐字节一致，生成结果13701字节。原说明两段保留校验通过，所有应用ID均为app_17jva2s4uvj。具体校验和哈希见outer-entry-verification.json。

主会话仍需通过允许的DOM读取验证真实文件入口、页签切换及正式iframe。此处未做浏览器操作、生产业务写入、发卡或发布。
