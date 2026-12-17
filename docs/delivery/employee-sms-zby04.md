# 员工手机登录短信网关

2026-12-17后续覆盖。用户提供阿里云凭证、短信签名“一点停”和模板`SMS_109370005`，要求打通真实验证码发送。服务端完整配置`AISERVICE_SMS_ACCESS_KEY_ID`、`AISERVICE_SMS_ACCESS_KEY_SECRET`、`AISERVICE_SMS_SIGN`与`AISERVICE_SMS_TEMPLATE`时，员工短信直接调用阿里云`SendSms`，使用`name`变量和四位码。仅`body.code === 'OK'`后激活数据库验证码。阿里云报错或超时不会降级重发，避免重复短信。没有完整阿里云配置时沿用下述zby-04网关配置。凭证只保存在服务端环境，不进入代码或证据文件。

管理员诊断在阿里云模式返回`provider=aliyun`、`configured=true`、`transportReachable=null`。这代表配置完整，没有执行短信发送或证明手机实收。真实阿里云只读查询模板与签名均返回HTTP403/NoPermission，尚不能据此判断`SendSms`权限。由于没有本人确认的接收号码，本批真实短信受理、实收与登录仍待验证。

2026-12-17按用户提供的sms-sender-zby-04.zip接入现有艾服务手机登录。用户要求直接点击手机链接，飞书内使用原生身份，外部浏览器通过手机号验证码登录。

员工短信由主应用后端生成四位数字字符串，调用zby-04的`POST /sms/sendText`。请求体包含`phone`、`templateId`以及`params.name`。模板默认`SMS_109370005`，验证码保留前导零。仅HTTP成功且响应JSON的`success`严格等于布尔值`true`时激活验证码。失败、超时、格式错误或重定向均报错。

| 服务端配置 | 用途 |
| --- | --- |
| `AILIANKE_TRANSFER_BASE_URL` | 网关根地址。包内README指定`http://172.28.4.229:8080`，旧`10.10.22.39`仅作为历史来源 |
| `SMS_TEMPLATE_ID` | 员工短信模板，默认`SMS_109370005` |
| `AISERVICE_CUSTOMER_SESSION_SECRET` | 现有验证码HMAC及会话用途分离签名密钥 |

验证码仍保存在现有数据库中，保存HMAC，十分钟有效并原子一次消费。继续使用每分钟一次、每小时五次和最多五次验错的约束。登录接口只接受四位字符串。短信验证码、手机号和签名会话不写入正文日志。客户独立验证码沿用原六位及五分钟规则。

没有复制包内Python发码页面，也没有增加Redis。使用现有Nest后端和数据库实现相同网关协议及验证码生命周期，保持员工身份、本人任务、附件、退出和过期授权链。

原生平台管理员可以读取`GET /api/employee-auth/sms-gateway-status`。它仅对配置的网关发送GET检查传输层可达性，不触发短信。该路由没有授权给手机入口的OpenAPI key。HTTP可达只证明请求有响应，无法证明模板成功受理或手机实收。

正式验收需要分别记录生产环境可达、网关`success=true`、手机收码、成功登录与本人任务读取。未登记的手机号无法取得员工会话。人员档案缺电话或网络不通时，继续保留相关验收未完成，不能用隔离验证码替代。

当前发布与实际证据见`.scratch/sms-zby04/verification.md`。
