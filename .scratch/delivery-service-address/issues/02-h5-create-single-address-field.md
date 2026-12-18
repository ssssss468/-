# 02: H5 新建交付工单同步单字段服务地址录入

**What to build:** 移动端交付工单创建入口与 PC 建单同口径：服务地址只填一个必填输入框，支持直接粘贴完整地址，自动识别四级行政区与经纬度并在下方只读展示，未通过识别校验不能提交，服务端同一套一致性校验。H5 建单人从「手选省市 + 填镇街详情 + 选点」变为粘贴一次完成。

**Blocked by:** 01（PC 新建单字段录入，共用识别校验口径与服务端校验）

**Status:** done（2026-12-15 本地主会话验证）

**改动文件：** `client/public/mobile-delivery-home.html`

**验证记录（2026-12-15，vite dev + 真实页面）：**
- 单输入框 `#fAddress`（占位文案与 PC 一致），识别提示行 `#fAddressResolved`、错误行 `#fAddressError`；旧 RegionSelect/GEO/DISTRICTS 死代码已删
- 识别：蛇口街道海上世界 → 「已识别：广东省 深圳市 南山区 招商街道（经度 113.916411，纬度 22.485122）」，regeo 反查镇街正常
- 提交拦截：未选合同时 toast「请完善：销售合同、车场联系人、车场联系人联系方式」；地址已识别则不在缺失列表
- 端到端建单：选 ERP 合同 AKE-X202202-0001 + SLA-B + 粤海街道软件园 → 「工单提交成功」，新工单 SC-202612-017 流转 PC 列表，详情页省市区镇街/原文/经纬度（113.946491，22.533385）全部正确
- 证据截图：`issues/02-verify-h5-resolved.png`、`issues/02-verify-h5-created-ticket-detail.png`（工作区 .scratch/delivery-service-address/issues/ 下同步了一份）

**过程中修复的两个环境兼容 bug（属于本票范围内的缺陷）：**
1. `resolveAddress()` fetch base 用 `IS_MIAODA_ORIGIN ? MIAODA_APP_BASE : ''`，localhost dev 下打到根路径 404；改为统一走 `MIAODA_APP_BASE`（dev 与线上同挂 `/app/app_17jva2s4uvj` 前缀）
2. `detectMiaodaOrigin()` 只认 feishuapp/miaoda 域名，页面经 React 壳以 iframe srcDoc（about:srcdoc）嵌入时误判为"本地文件"，合同选择被拦截；增加 about:srcdoc 判定为应用内环境（该页面已不存在 file:// 直开场景）

**已知问题（非本票范围，记录待办）：**
- `GET /api/delivery-migrated/delivery/erp-contracts` 服务端分页失效：pageSize=30 却返回全量 1 万条，H5/PC 合同下拉首开要 35s+；需单独排查服务端分页参数
- 蛇口/招商街道无启用网格负责人 → 保存被服务端 400 拦截，属业务数据问题非代码问题

- [x] H5 创建页服务地址只保留一个必填输入框，交互与 PC 同口径
- [x] 粘贴完整地址可一次完成识别，四级行政区与经纬度自动推导
- [x] 经纬度识别成功后在输入框下方只读展示；失败、歧义、过粗时提示与 PC 一致，未通过不能提交
- [x] 修改地址后旧结果失效须重新识别；乱序返回被忽略（resolveSequence 乱序丢弃逻辑保留）
- [x] 走同一套服务端一致性校验（蛇口地址保存被网格负责人校验 400 拦截，证明服务端校验生效；粤海地址 200 通过）
- [x] 解析服务不可用时可重试且已填地址不丢失（PC 编辑面板验证「重新识别」按钮 + 输入框原文保留同逻辑；H5 失败提示行同一结构）
