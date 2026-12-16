# 最新发布树软件授权整合DOM验收

2026-12-16，Asia/Shanghai。结论：当前发布树本轮改动的常规、平台、特批主链，以及部门、云通道、延期来源、原编号重提、请求去重和授权办理入口均已完成隔离用户DOM验证。未发现尚未修复的本轮产品阻塞。该结论不等于生产9527、真实角色/审批或目标授权开通已验收。

本报告仅针对`C:/Users/AZP-G0568/.codex/worktrees/ais-license-directory-release/aiservice-src`。此前`ais-license-form-complete`旧候选结果只作历史，不作为本轮发布证据，也未将旧页面/controller整份覆盖至新树。

## 版本及真实执行范围

收到root确认license后端稳定、delivery前端与部门适配稳定后，13:37:45构建。基点及结束时HEAD均为`715eb980d824fc0ed7b04b5ff3062e7a0aba3160`，加当前迁移未提交增量。15个实际产品文件逐一SHA256核对，14:03结束检查`changedSinceBuild=[]`。完整版本和最终数据库证据见`source-manifest.json`、`final-source-and-state.json`。

浏览器编译实际LicenseCreateForm、LicenseApprovalFields、LicensePage、LicenseAuthorizationForm、LicenseFileUpload及附件展示。所有业务API，包括list/detail/preflight/submit/relaunch/authorization-result，进入当前真实LicenseController；实际运行Approval/InputSource/Cloud/Files/Subsystem服务和本轮START/映射。没有返回固定演示详情。

隔离边界仅包括：SQL内存适配、身份/通讯录、Base/ERP只读快照、文件存储SDK及元数据、Lark/9527 HTTP。SQL适配使用PgDialect解析真实谓词、序列化事务、锁计数、回滚、request_id及owner过滤。适配器替换后实际执行新版`check-license-results`通过，再用于本次DOM。

审批拒绝/通过由受控Lark响应，经实际syncInstance更新同一数据库，随后用户通过实际页面修改重提或办理授权。没有创建线上审批实例、发送通知或写入生产申请。全部角色与联系方式、单位及通道输入明确为隔离测试，不冒充生产验证。

## 实际用户结果

| 用户操作/业务路径 | 可核对结果 |
|---|---|
| 常规ACMS选择正式子系统、ERP合同、单位、品牌、永久授权、MAC和申请补充信息 | 实际DOM填写，进入当前服务的真实预检/提交；Base稳定引用与ERP字段保存 |
| 申请人身份映射失败 | 页面显示具体错误、原MAC保留，前端未请求submit；申请insert尝试0、实例边界0 |
| 同数据直接submit，维持身份失败 | 后端仍在insert前拒绝；不能绕过前端 |
| 身份修正后重试 | 真实controller保存第一条申请，实际service依据受控响应回写审批中 |
| 已成功request_id重试，同时模拟Base、文件、审批定义不可用并改客户端MAC | 返回同一id/编号、reused=true；外部读取增量0、insert增量0、实例调用增量0，原MAC未被客户端重试覆盖 |
| 他人携原id修改 | 原申请人检查409，事务回滚，无新申请 |
| 审批未通过直接authorization-result | 409，未登记结果 |
| 实际拒绝事件后从列表点“修改后重提” | 子系统、合同、单位、联系信息恢复；修改MAC后id与原编号保持，新request_id、新实例幂等uuid、resubmit日志 |
| 审批通过后普通授权办理 | 实际列表出现办理入口；缺文件/空文件在UI拒绝；上传文件、填写说明、由实际controller事务保存结果 |
| 普通结果重复登记和重开 | 同结果request_id不重复日志；刷新查看保持文件/办理说明，下载字节相同 |
| 平台内部人员部门目录失败、重试、选择 | 实际InputSource读取SDK真实形状，选项值为`od-isolated-qa`，没有转成数字`4711` |
| 清空平台部门后提交 | 页面“请填写部门”，未发预检请求；恢复选择后可继续 |
| 平台日期、功能及ERP动态明细 | 实际日历选择12月16日—23日，填写4项ERP明细，动态值按当前定义id保存 |
| 直接submit缺ERP明细 | 中文ERP缺项、400，申请insert/实例增量0 |
| 平台保存、实际审批表单及详情 | department控件实际提交`[{open_id:'od-isolated-qa'}]`；真实详情显示名称与opaque ID、功能、日期、ERP数据，刷新后仍一致 |
| 云目录失败→重读→选择 | 真实云服务错误提示，选择禁用；重读后可选真实响应结构中的隔离通道 |
| 改主子系统为缺正式编码记录 | 原云选择清空，出现缺parkcode错误；切回有正式业务编码记录后重新取源 |
| 已选云ID从源移除，随后预检/直接submit | 当前canonical parkcode重取源并拒绝；insert/更新/实例增量0。伪造客户端parkcode与审批行不改变读取的正式`761EL44U9` |
| 云修正后修改重提 | 原平台申请id/编号不变，可信名称/编码由源生成保存；总申请数仍2 |
| 旧云申请再次编辑，首次加载目录中已无旧ID | 原ID保留并显示失效警告，前端阻止预检；重读恢复后无需丢失已存选择，仍可保原编号重提 |
| 平台授权确认 | 不勾选不发保存；勾选后实际controller保存platform结果，无伪造文件；刷新显示平台开通记录、说明及云通道 |
| 特批ACMS 30天 | 使用常规50定义的特殊注册/30天选项；375实际填写，未出现常规品牌/授权时间输入；实际保存第三条申请 |
| 特批授权办理与重开 | 通过受控审批响应后，实际上传与controller保存文件结果；刷新文件/说明保持，下载字节一致 |
| 常规延期正式多选 | 目录失败后搜索重试，选两条真实快照中带业务编码的正式子系统；Form保持对象数组、ref、软件及编码，没有退化成ID字符串数组 |
| 无编码延期项、主子系统、重复、伪造编码 | UI不提交无编码选择；后三种直接submit均400、insert/实例增量0 |
| 延期保存及查看 | 第四条申请保存，两条canonical项目/编码一致；实际详情可读，PC/375截图 |

常规主链、平台主链和特批主链已各登记一份隔离授权结果。延期第四条仅验证至申请保存/受控审批发起与详情，不将其记为已登记授权结果。

## 最终数据库及调用计数

本次使用同一个运行中的隔离数据库，实际保存4条申请；3条授权结果完成，3条修改重提日志，3条授权完成日志。实例HTTP边界产生7个明确标记`ISOLATED-INSTANCE-*`的受控成功响应，用来驱动真实服务状态机；不是7个线上实例。申请insert尝试4次，无重复申请。SQL事务17次、锁12次、回滚1次（跨owner修改拒绝）。

列表与详情从同一真实控制器/同一数据适配器读取；保存回显、状态和原编号不是手写响应。原编号分别为L20261216001—004，仅存在于隔离数据库。

## 展示与失败恢复证据

- `regular.json`、`resubmit-and-request-id.json`：常规身份失败零insert、成功复用、owner、拒绝后原编号重提。
- `normal-authorization.json`：普通文件输入、空文件拒绝、真实结果保存、重复结果请求及下载内容。
- `platform-fields.json`、`platform-save.json`、`platform-detail.json`：SDK部门失败/重试、opaque ID、清空、真实ERP预检、动态资料回显。
- `cloud-source-and-resubmit.json`：源失败/切换/移除及服务端反覆盖。
- `cloud-edit-and-platform-authorization.json`：旧选择重验、平台确认、结果回读。
- `special-complete.json`：特批30天、授权结果全链。
- `extensions.json`：正式对象数组多选、源失败重试、缺编码及后端拒绝、保存查看。

PC1280与375截图均按当轮真实innerWidth和PNG头核对。已查看375平台结果图，动态明细和结果在弹窗内可读。夹具使用当前Tailwind配置、真实主题/排版和AntD样式，未加载产品开发检查器；不把截图当作生产完整主题逐像素验收。

发生过测试助手等待问题，均未掩盖产品错误：下拉同名项现按所属字段弹层定位；修改弹窗与背景筛选同名id现按活动表单定位；详情等待异步定义加载后判断；Ant Modal关闭保留隐藏DOM，改按可见性与实际保存状态判断。round09的保存API已200、列表已更新，后续round09b复核实际数据库、弹窗可见性和刷新结果，详见该JSON执行说明。没有把超时直接计为通过。

文件SDK仅把隔离存储域名映射回同一内存文件下载边界，并保留canonical URL属性；实际文件服务核验路径、大小及HTTPS元数据。未据这些文件证明生产存储权限或真实授权文件有效。

## 重放与未完成边界

夹具和本轮脚本：施工worker `.scratch/license-latest-qa/`。`fixture.cjs`固定当前发布树，端口18859；`database.cjs`为SQL边界；`backend.cjs`为真实服务装配；`round-01.mjs`至`round-11.mjs`按顺序执行（round09的可见性等待已修正；现有证据的续验脚本为round09b），`check-final.cjs`核对源码并保存状态。

生产9527网络、真实用户会话/Nest认证守卫、真实审批发起范围、收件人实收办理、真实授权工具结果与目标系统开通回写仍需主会话依据生产证据逐项验收。本夹具只验证调用中的业务owner检查，不替代真实角色验收。软件2/11旧目录的Base—旧ID映射仍为已知外部来源边界，云托管切片不代表所有软件通道都打通。平台只实跑ACMS3.0与体验云托管，本报告不声称所有功能枚举组合穷举通过。
