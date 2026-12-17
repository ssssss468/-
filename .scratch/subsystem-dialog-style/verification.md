# 创建子系统弹窗样式验证

2026-12-17。正式实现工作树 ais-subsystem-dialog-style/aiservice-src。

本次调整子系统管理创建入口、管理创建弹窗与工单内共用创建弹窗。沿用现有蓝色及系统字体，宽屏720px弹窗与两列表单，手机单列，标题及按钮固定，中间独立滚动，选择框和按钮至少44px，备注通栏。项目及软件类型空值显示明确提示。

前一旧树候选因合并遗漏taskContext而撤回，已恢复旧树最新组件。本次由最新完整组件增量实现，固定项目、revision、请求恢复与权限链路均保留。旧候选f388ceb/ab7ac58不得发布。

## 已完成验证

- 49项相关回归全部通过，见regression.txt。
- 前后端类型、全仓Oxlint、Stylelint、正式子系统来源检查、差异空白检查通过。
- Nest220文件、Vite构建通过，存在既有配置和包大小提示。
- 实际组件320×640、390×844、768×900、1440×900及1280×600布局通过，见layout.json及ui截图。
- DOM操作完成选择项目、选择类型、切换系统清空类型、填写备注与创建、成功后继续创建重置及取消。
- 模拟保存成功但响应丢失，原requestId重试只写一条档案。工单入口读取失败后重试成功，固定项目不可修改，提交revision7且创建成功。见interactions.json及check-interactions.cjs。
- 浏览器操作使用DOM与协议，不使用系统鼠标或键盘。

## 发布比较

比较线上release7720097979475151885的cc41a06f1e0d76c1cdf5724f4e209f103c210a66与候选181ee730f9ef23b96ec532adf549bf3e80b39586，应用源码仅两个子系统前端文件，见release-diff.txt。最新验收样式、调试转派及手机建单增量已合入。

发布结果及正式页面复验见release.json、production-resources.json及production-layout.json。隔离创建不等于生产业务创建验收，实体手机未验。

## 正式结果

创建子系统弹窗样式已上线（2026-12-17）。管理创建和工单内共用弹窗统一宽屏720px两列、手机单列、固定标题与底部按钮及中间滚动，选择框和按钮至少44px，项目与软件类型空值提示已修复。沿用现有蓝色及系统字体。release7720100272559508457 finished @181ee730f9ef23b96ec532adf549bf3e80b39586，error_logs=[]。49项相关回归、双端类型/全仓Oxlint/Stylelint/正式来源/Nest220/Vite通过。真实组件五组宽度及填写创建、响应丢失同请求重试去重、工单固定项目/revision/读取重试通过。生产真实弹窗1440/390/320三宽度及正式资源200通过，取消退出，零生产业务写入或通知。实体手机未验，在线WorkBuddy基线微信登录未同步。旧合并候选已撤回，正式增量保留taskContext。证据ais-subsystem-dialog-style/aiservice-src/.scratch/subsystem-dialog-style/。
