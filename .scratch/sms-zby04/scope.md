# zby-04员工短信登录接入

Status: needs-info

用户2026-12-17提供sms-sender-zby-04.zip并明确用于手机登录。沿用mobile-link-auth和全量05票，本次增量替换员工短信发送，不另建重复父任务。

## 来源与选择

压缩包SHA256为82A8DCBDD198D9515AF8E97B315B53102FFE0879E9897349D77377B8677AF3DC。已检查app.py、README、接入指南和原测试，没有执行包内启动脚本。README明确172.28.4.229:8080为本包zby-04地址，10.10.22.39是历史地址，采用README当前地址。

## 实现范围

后端使用TypeScript按包内协议POST /sms/sendText，发送phone、templateId、params.name。AILIANKE_TRANSFER_BASE_URL服务端配置，SMS_TEMPLATE_ID默认SMS_109370005。四位数字保留前导零，网关HTTP成功且布尔success=true才激活验证码，不以msg或字符串true判断成功。十秒超时和异常返回失败，不降级到旧发送商。

员工登录后端与手机输入同步四位，十分钟有效。复用现有数据库HMAC和原子消费，无需新建Redis依赖，保留一分钟及每小时五次发送限制、五次验错上限、人员在岗、手机号归属和八小时会话。客户独立验证码继续原六位及五分钟规则，本次只针对员工手机登录。飞书内链接免登录入口保持。

增加仅原生登录管理员可读的/api/employee-auth/sms-gateway-status，使用GET探测配置地址，不发短信、不带手机号和验证码，不向手机入口key授权此接口。结果区分HTTP可达及超时，不把可达当短信受理或实收。

## 验证和边界

本机TCP连接172.28.4.229:8080五秒超时。生产运行时检查待发布后验证。用户正式人员电话上一轮为空，本轮未代填、未向其他员工发码。实际网关受理、短信实收和真机登录仍待验收。其余工程和隔离HTTP验证见tests.tap及后续verification.md。

## 最终结果

release7720082127484210456 finished @4894a32，生产四位页面已通过。生产GET连通诊断返回不可达，和本机超时分别记录。51项回归通过，实际短信未发送。详见verification.md。
