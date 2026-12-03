# 艾服务客户报修 H5

这是独立的 Vite 入口，源码与现有妙搭工作台同仓维护。构建产物位于 `customer-h5/dist`。

## 本地体验

在 `aiservice-miaoda` 仓库根目录执行：

```powershell
npm run h5:demo
```

打开终端输出的地址。演示手机号为 `13800138000`，验证码为 `123456`。演示数据保存在当前浏览器，附件只保存文件名，短信、Base 写入和飞书通知均为演示范围之外的正式后端功能。演示页面请使用虚构资料。

## 手机预览

运行 `npm run h5:demo:lan` 后，让手机与电脑连接同一个 Wi-Fi。在手机浏览器打开终端显示的 Network 地址，例如 `http://10.20.0.177:5178/`。地址以电脑当前的局域网 IP 为准。电脑需保持预览服务运行。公共 Wi-Fi 若隔离设备，可以将两台设备切换到同一个可互访的网络。

## 正式部署

`npm run h5:build` 默认构建正式版，向同源 `/api/customer` 请求。可通过构建环境变量 `VITE_CUSTOMER_API_BASE` 指定接口前缀。建议以 HTTPS 同源反向代理部署，配合 HttpOnly 会话 Cookie。正式版没有演示登录。后端接通前，正式页面会显示连接失败。

## 接口约定

响应类型见 `src/api.ts`。成功响应直接返回 JSON 数据，退出返回 204，错误响应体为 `{ "message": "可对外展示的说明" }`。会话失效返回 401。

| 方法与路径 | 请求 / 响应 |
|---|---|
| GET /session | 客户会话 `{ maskedPhone, phone, contactName? }`，未登录返回 401 |
| POST /auth/sms | `{ phone }`，返回 `{ retryAfterSeconds }` |
| POST /auth/login | `{ phone, code }`，建立会话并返回 `{ maskedPhone, phone, contactName? }` |
| POST /auth/logout | 注销当前会话 |
| GET /projects | 返回该客户有权报修的项目数组 |
| GET /tickets | 返回该客户提交的工单数组，按提交时间倒序 |
| GET /tickets/:id | 返回工单详情，时间线按时间升序 |
| POST /tickets | multipart，字段 `projectId`、`category`、`description`、`contactName`、`contactPhone`、`requestId`、可重复的 `files`，返回新工单 |
| POST /tickets/:id/rating | `{ score, comment }`，返回更新后的工单 |

- 工单 ID 使用 URL 安全字符（字母、数字、下划线、短横线）。时间使用 ISO 8601。
- 提单联系人和联系电话默认使用当前会话的登记姓名与已验证手机号，允许修改。后端应分别保存提单归属和实际联系信息。
- 工单详情的 `serviceContact` 返回对客户公开的当前接单人姓名和服务电话。无人接单时省略，已办结时可保留最后一位处理人。转派后的展示以新待办接单情况为准，电话仅返回已授权对外的号码。
- 工单详情的 `resolution` 可返回服务人员提交并对客户公开的 `cause`（问题原因）和 `solution`（解决方式）。未提交或未公开时省略对应内容。
- 工单和可见附件访问由后端校验会话和归属。附件 `url` 使用同源根相对下载地址。
- 后端重新校验项目提单资格、文件格式大小和重复提交，按当前项目「默认接单负责人」派单。页面不接触 Base 凭证、客户档案原始数据或员工飞书身份。
- 正式接口需要接入真实短信、工单 Base 和飞书派单。前端已实现以上接口的调用。
