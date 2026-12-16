# 页面使用端与响应式兼容

Status: in-progress

用户2026-12-16要求核对手机使用页面、手机和PC共用页面，并使页面与交互兼容两端。基于sprint/default 3f5fe12，最近已核查线上finished release7719888179867962657 @2eb5e9d。

按使用场景确定主次，所有对外正式页面均要求在手机及PC可访问、内容可读、授权操作可达。手机首页、本人任务及客户报修采用移动优先，PC浏览仍可使用；执行、关联、派单、审核、客户确认属于双端共用，禁止根据URL含不含m判定使用端。后台目录和配置采用PC优先，手机支持授权查看、搜索和单条操作，密集列表在自身容器滚动。

本轮为现有页面响应式兼容增量。修复共享后台框架的小屏导航及内容宽度、共享弹窗视口和关闭操作、本人任务筛选/详情/附件/底部安全区，以及关联/派单/转派表单的收缩与换行。保留正式数据、流程状态、角色、固定二维码、真实定位及未保存保护。不代替现有手机六票完整设计，不更改待确认的详情字段一致性口径。

验收覆盖320/360/390/768/1024/1440视口，检查整页溢出、导航文字、菜单开关及路由关闭、桌面侧栏恢复、长内容、按钮、日期和附件、弹窗滚动和关闭、只读及错误恢复。桌面模拟与真实设备分别登记，无法连接真实手机时不得宣称真机完成。

## 派单

- 主会话负责分类清单、ServiceCenterApp及responsive-layout.css、共享Dialog、集成和浏览器验证。
- Newton负责MyWorkPage.tsx及mobile.css，记录worker-task-panels.md。
- Mendel负责ProjectAssociationPage、ProviderAssignmentPage、DebuggingTransferPage、DebuggingAssistAssignmentPage，记录worker-assignment-pages.md。

各组写入互不重叠，同一独立树集成，不覆盖其他并发会话功能。
