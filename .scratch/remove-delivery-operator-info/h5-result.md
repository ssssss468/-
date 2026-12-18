# 票 02 H5 开发结果

执行日期为 2026-12-15。起点提交为 1c4718f。已完成实现与本地验证，待主会话统一审查、集成与发布。

## 改动

仅变更 `client/public/mobile-delivery-home.html`，删除 8 行。

- 删除新建表单中的「运营方/使用方信息」字段容器及 `fOperator` 输入框。
- 删除 `buildTicketPayload()` 对已移除控件的读取。
- 删除 `submitTicketToApi()` 请求体的 `operatorInfo` 映射。
- 删除 `openTicketDetail()` 对旧单 `t.operator` 的展示行。

共享 schema 与接口服务没有修改。旧客户端及历史值的兼容由现有共享 schema 继续承载。

## 验证

本地执行 `node .scratch/remove-delivery-operator-info/verify-h5.cjs` 通过。

验证脚本读取修改后的完整 HTML，使用 VM 检查全部内联脚本语法，从实际脚本 AST 提取现有函数，并通过与 HTML 真实 ID 集合对应的 DOM 夹具执行表单校验、构建载荷、合同上下文读取、工单创建和项目关联查询。夹具 HTTP 请求全部在进程内处理，未向线上发请求或消息。

具体断言包括表单缺少 `fOperator` 时正常执行、载荷和 POST 请求都不携带运营方字段、地址与经纬度和四级地址字段正确、联系人及联系方式正确、合同销售员来源正确、需施工时施工计划日期正确、创建成功记录正常保存、含运营方旧值的工单详情不再显示该字段且联系人和项目负责人仍显示。

`git diff --check` 通过。对 H5 HTML 检索 `fOperator|operatorInfo|t\.operator|运营方|使用方` 得到零残留。

## 验证边界

运行态浏览器交互与真实线上建单未实测。地址识别服务的实际网络请求由主会话集成验收核对。本票未提交、合并或发布。

验证脚本是工作区内的本地验收工具，可供主会话重新运行，不必随产品代码发布。
