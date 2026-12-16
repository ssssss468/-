# 派单、关联及转派共用页面屏幕适配

日期为 2026-12-16。本工作由主会话分工授权，直接在 ais-responsive-usage/aiservice-src 修改，未提交或发布。

## 依据与入口分类

已读取工作区及仓库 AGENTS、总基线最新版本头、系统与链接清单、开发自验清单，并检查 app.tsx 路由和页面使用的 UI 组件实现。

四个页面均为手机与 PC 共用入口，无手机专用页面，按屏幕宽度调整布局。ProjectAssociationPage 对应 /delivery/associate/:id，ProviderAssignmentPage 对应 /delivery/provider-assignment/:id，DebuggingTransferPage 对应 /delivery/debugging-transfer/:id/:requestId，DebuggingAssistAssignmentPage 对应 /delivery/debugging-assist/:id/:requestId。

源码确认的适配问题包括项目选择弹层固定 w-80、嵌套卡片占用较多手机内边距、标题和状态固定横排、提交和反馈同排、外部转派摘要标签占据固定横向空间，以及长资料名和选择器内容的宽度限制不足。

## 修改

- ProjectAssociationPage 使用手机 12px 外边距和 16px 卡片内边距，sm 及以上恢复原桌面内边距。标题和状态允许换行，整单字段支持连续长文本断行。项目按钮及候选显示完整长名称与地址，弹层跟随触发器宽度并受视口宽高限制，支持内部滚动。提交区在手机上下排列，sm 及以上横排并允许换行。同文件 AssociationSettings 的外边距和模式按钮也作局部适配。
- ProviderAssignmentPage 调整手机卡片内外边距和标题行高。服务商与人员搜索器限定容器宽度并使用组件现有 classNames 扩展约束弹层和选项。交底资料选择器支持长名称换行并约束弹层宽度。读取错误与重试按钮支持上下排列。手机提交按钮整行，详情弹窗缩小手机内边距并允许长文本断行。
- DebuggingTransferPage 在手机将服务地址、调试要求和现有交底资料按标签和值上下排列，sm 及以上恢复双列。保留调试要求文本换行。服务商及交底资料选择器支持长名称换行和视口内弹层，手机提交按钮整行。
- DebuggingAssistAssignmentPage 支持页面长内容断行，提高手机人员选择触发器最小高度，提交按钮在手机整行并支持文本换行。

适配采用已有 sm 断点，主要手机选择器和提交按钮最小高度 44px，sm 及以上主要触发器与提交按钮恢复 36px。项目候选与下拉选项继续保持至少 44px。

修改只涉及四页的 className/classNames。没有新增局部 CSS 文件。最新网格创建入口、唯一地址默认建议、正式项目/子系统创建、ParkCode、客户评价及字段精简沿用现有实现。API、表单值、提交载荷、revision、权限与任务状态分支通过 AST 比对确认一致。

## 检查结果

- git diff --check 针对四页通过，仅有仓库既有 LF/CRLF 转换提示。
- TypeScript parser 对四页 JSX 语法解析通过。
- 使用 TypeScript AST 对当前文件与 HEAD 对比，排除 className/classNames 和无语义 JSX 空白后，四页 AST 一致。此项核对覆盖非样式代码，不能替代运行态验收。
- 已逐页检查待办、完成、失效/作废、错误及只读相关 JSX 分支的样式差异。
- 全程使用终端及文件操作，未调用浏览器或系统鼠标、焦点、键盘控制。

## 未覆盖及主会话验收切面

类型、lint 和实际浏览器验证由主会话统一执行，本工作未重复执行或宣称已通过。真实手机、软键盘、触摸、横屏和生产卡片跳转未实测。当前仅完成源码修复和上述静态检查。

建议主会话覆盖 320/375/390/430/768/1280 宽度，检查页面 scrollWidth、长地址、无空格英文项目名、长人员/服务商名、交底资料长文件名、项目选择与分页、搜索弹层、错误重试、提交反馈及详情弹窗。特别核对 Select 的 portal 内选项换行和 BaseCombobox 弹层宽度。

SearchableOptionSelect 的 portal 选项、GridAssociationCreate、SubsystemAssociationPanel、ProviderAssignmentDetails、WorkInfoDetails 等子组件源码未修改，需主会话一并验证实际嵌套显示，尤其新建正式项目/子系统表单与历史附件长内容。此处通过父级断行和宽度处理提供局部适配，尚无实际浏览器结果证明全部嵌套内容无溢出。

共享树中出现其他工作者对 MyWorkPage、mobile.css、ServiceCenterApp 等文件的并行改动，本工作未编辑这些文件。未重做旧六票手机设计，未改共享全局 CSS 或任务面板 CSS。
