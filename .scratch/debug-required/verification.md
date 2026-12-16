# 调试要求合并验证

2026-12-16。用户授权to-spec、to-tickets、派单开发及测试，常规验收与拆分免逐次确认规则适用。起始生产release7719749231590329608 finished @495185a，error_logs为空。

## 开发及审查

来源与执行、页面联动两票分别使用独立Git工作树开发，主会话集成审查。数据库沿用onsite/none，remote兼容为onsite，未批量改写历史执行快照。ERP 0和1明确映射，Base当前与历史明确文本归一，未知文本不误判无需调试。Base列非空仍使用旧onsite存储兜底，未知描述为draft，不能将兜底当作来源已明确。

产品代码旧线上调试、线下调试、远程调试、上门调试的显示文案已清除。共享模块仅在兼容Base历史文本的输入表中保留旧字面量。验收要求的线上和线下模板独立保留。覆盖清单见coverage.md。

## 工程和服务

- 双端TypeScript、全树Oxlint、集成后Nest178文件构建、Vite6383模块构建通过。
- 来源、H5真实脚本、DTO、Base投影、调试转派、任务、项目关联、兜底、子系统及页面共72个测试通过。
- 真实调试服务85断言通过，独立全局签退服务107断言通过。隔离地址解析不算真实定位。
- 任务动作、字段条件及节点SSR、来源门禁、9派单与72角色生命周期检查通过。
- 适配旧回归中remote免签到的夹具，字段测试使用已有到访事实，专项明确验证remote未签到拒绝。修复旧SSR夹具未覆盖并发全局提交组件及预约文档缺fields的测试边界。
- 完整记录见checks.json。构建和详细输出保留本地日志。

## 实际DOM与真实服务HTTP

ego-browser仅DOM和协议操作，没有使用系统鼠标、焦点切换或系统键盘。

真实React执行面板、服务商整单组件及H5详情组件连接真实DebuggingExecutionService，持久化与文件边界隔离。onsite和remote均展示七个节点及需调试，未签到字段锁定，缺项回单不产生请求写入。legacy remote签到后填写一致/合格，保存并刷新回显。保存失败不弹签退，取消继续填写，选照片不自动签退，签退失败后重试成功。重开进入第2次到访，原草稿保留，未提供虚拟定位成功。历史无到访的已提交remote单保留回单、客户确认和固定二维码，不补签到。none不展示执行节点或按钮。完整结果见browser-results.json及截图browser-legacy-reopen.png。

隔离HTTP包装曾因错误结构与axios不一致导致等待具体错误文案超时，按真实axios错误结构修正后全程复验通过。未因此改产品逻辑。

## 生产范围

发布前真实合同AKE-X202612-125上下文GET200，原始ERP调试0、当前存储onsite，验收null保留。SC-202612-030执行GET200，当前已进入debugging/pending_debugging/canEdit=true，已有一次真实到访。仅只读，没有修改该签到、提交或发送通知。证据production-before.json。

本轮生产真实定位、签退、客户扫码、消息实收及完整审核链未执行。隔离测试不能代替生产全链验收。

## 工作区与发布

集成树C:/Users/AZP-G0568/.codex/worktrees/ais-debug-required/aiservice-src。Desktop关联工具返回Choose a registered linked Git worktree，未能附到聊天，Git独立工作树正常。

发布及并发集成记录将在本节追加。总基线与外部HTML使用sync-docs脚本按最新版本插入，历史维护行保留。

## 并发集成后复验

已合入origin/sprint/default@58b467f，保留协助每次通知、授权表单及网格匹配更新，合并提交9db2108。双端类型、全树Oxlint、Nest构建、72来源业务测试、85调试及107签退断言、任务动作和来源门禁再次通过。真实React与真实服务HTTP的完整DOM套件再次通过。生产发布前基点release7719754046298475521 finished@4716773，拟发布差异包含远端58b467f的并发更新，逐文件核对无回退。
