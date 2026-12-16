# 验证记录

## 影响及实现
2026-12-16 用户截图确认施工底部只需两个全局按钮，各步骤无需重复办理按钮。修改共用ConstructionExecutionPanel，保留原save/submit服务契约、权限、清单校验、跨天历史、版本恢复和审核。只改用户可见入口；字段动作与异常恢复保留。

## 实际页面验收
真实React组件+真实ConstructionExecutionService HTTP，隔离数据库/预算/文件存储边界。ego仅DOM操作，没有占用系统鼠标、焦点或键盘。

20项断言通过，结果在browser-results.json：五个适用步骤各只有一组全局暂存/提交；缺项弹窗无submit请求且可定位；上传中两个按钮均禁用；跨步骤上传及暂存、双击仅一次；刷新回读；保存失败保留本地与已存草稿；显式读取后重试；409读回不自动写入或覆盖本地；390无溢出；PC/审核只读无操作无写入；资料齐全从预约页调用一次submit进入待审核；提交后操作隐藏。global-actions-390.png已查看。

## 工程回归
双端类型、全树Oxlint、Nest185文件、Vite6396模块通过。任务动作回归按新需求更新：五步骤统一暂存/提交、无下一步按钮、字段仍可见；真实施工服务/清单/逐次历史及子系统来源回归通过。预览CSS单独Stylelint执行记录另补。

## 边界
测试中照片选择是真实file input事件，上传存储与预算为隔离边界；测试整单预置静态必填附件，仅动态过程照片通过页面补齐。没有将该隔离提交算作生产施工/审核完整验收。生产复用已有063，只切换查看适用步骤不代填现场完成或提交。

## 工作树
C:/Users/AZP-G0568/.codex/worktrees/ais-construction-global-actions/aiservice-src；Desktop attach返回Choose a registered linked Git worktree，Git独立树正常。

## 发布前集成回归
已合入389fff5服务商身份及异常提示增量；相对线上release7719799987019074492 finished @389fff5，本轮只有施工共用组件和任务回归两项产品/测试修改，其余为本轮规格证据文档。双端类型、全树Oxlint、任务动作、Nest185/Vite6397再次通过，预览CSS Stylelint通过。
