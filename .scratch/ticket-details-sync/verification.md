# 工单只读字段同步验证

日期：2026-12-16。

## 根因及范围
PC通过tickets与delivery/tickets/:id/fields读取，服务商确认通过provider-assignment/:id/details在任务权限内读取。两端底层共用DeliveryFieldsService.get，前端却分别定义字段列表，导致相同数据展示漂移。未把群任务办理人切换为管理员接口。

生产058：d3fd654a-d01e-49b3-9f90-27a4edea3004，两个只读接口均200/revision1、相同values键；PC当前也显示省市区经纬度，截图不作为删除依据。

## 实际页面操作
以真实React整页和隔离API通过ego DOM操作，不控制系统鼠标/焦点/键盘。
- PC DeliveryFieldsPanel与服务商确认页实际点击“查看工单”，21个共同字段顺序及值逐项一致，物料编码与内容、项目/施工清单/交底链接一致。
- 关闭弹窗后更新隔离数据，再点击打开触发第二次details请求并显示最新联系人；未读取管理员fields端点。
- 注入details失败，弹窗展示重试，旧资料不作成功展示；点击重试正确读取。
- 390px无整页横向溢出，dialog-390.png截图已观察。
- null施工要求显示缺失而非无需施工，缺坐标占位、未关联项目、服务等级当前覆盖值与来源回退、历史运营方空值正确。
- 没有任何POST或PUT。

## 权限及兼容
服务端路由、任务群成员/管理员判断及写接口均未改动。PC编辑表单专用地址识别、地图选址和revision保存沿用，常规只读态改用共用组件。服务商元信息/合同名称/已选人员/关联子系统/验收附件保留专有区。其他三角色转派、H5执行区及项目关联旧接口属于已有其他任务，不混入。

## 验证边界
本地API故障及更新为隔离夹具，仅验证真实组件行为；不能等同于生产业务写入、真实发卡或群成员账号接力。生产058未修改数据。发布后仍需两入口只读比较与资源提交号核对。

## 工作树
C:/Users/AZP-G0568/.codex/worktrees/ais-ticket-details-sync/aiservice-src。Desktop attach返回Choose a registered linked Git worktree，Git独立工作树正常。

## 发布前集成
已合入origin/main ec7a23a，保留最新PC共用执行/附件路径及施工跨天保存、群消息uuid修复。线上对照release7719791595474472143 finished @82980ea，error_logs=[]；相对该提交完整差异18文件仅本功能4个产品组件和规格/回归/交接。
双端类型、全树Oxlint、预览CSS Stylelint、子系统来源、Nest185文件及Vite6391模块通过。check-briefing-files服务及PC/H5/确认页面回归通过；合入并发TicketAttachment后其SSR夹具需提供window.location.origin，以node -e临时注入https://example.org环境后运行通过，未改业务附件组件或测试断言。真实浏览器DOM已覆盖实际window环境。

## 正式发布与生产复验
release7719792967364496386 finished @aacaef340890613109cb42610e970660f701eb0a，error_logs=[]。线上原82980ea及其最新文档均保留；最终48文件完整差异仅4个产品组件与本轮/并发规格证据文档，无其他产品改动。
已用实际生产058进入PC查看详情，再进入服务商确认实际点击查看工单，21共同字段、物料表、链接逐项相等。关闭重开再次相等，390宽度通过。资源路径精确含aacaef3；details GET200/revision1未变，无业务POST/PUT。销售员平台UserDisplay异步加载，等待真实姓名加载后比较；最初等待仅字段节点出现过早导致空姓名与已加载姓名不一致，已据现场DOM核实修正测试等待，未伪报为业务缺陷。production-comparison.json保存最终结果，production-intermediate.json保存测量校正证据。
总基线v3.65、AGENTS索引、每日日志及外部HTML已同步。在线副本实际打开仍为微信扫码登录页，未同步在线文档。PC编辑业务写入和非管理员群成员独立账号接力未本轮实测。Windows既有预提交npm子进程问题，人工双端类型、全局lint、构建和相关回归通过后SKIP_GIT_HOOKS提交。
