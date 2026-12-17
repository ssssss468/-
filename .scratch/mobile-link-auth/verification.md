# 手机链接登录发布与验证

Status: needs-info

Execution: published-requester-phone-missing

员工正式入口为 https://m9odojouw5.feishuapp.com/app/app_17m3k7g91jy/delivery/m/start 。直接点击使用。飞书内按原任务路径进入主应用身份链路，普通浏览器只展示手机短信登录。客户评价、验收和交底的业务二维码继续保留。

主应用最终release7719915721534737646 finished，commit 53dc58031bce2c227b7707ae02af8a81a7d84a9a，error_logs=[]。手机入口release7719915085963971886 finished，commit 7c55288562c7907713a8040d961eee8f07c1562e，error_logs=[]。主应用Tenant与require_login=true保留，手机入口scope=All与require_login=false已回读。短信登录开关已启用，正常新卡及员工工单链接使用新入口，未群发、重发或批量修改旧卡。

## 已完成

- 独立手机入口复用同一正式工单与当前前端构建，不复制数据库或维护第二份业务页面。
- 员工会话与客户会话用途隔离，签名、八小时过期、退出、在岗与手机号/账号变更复核、正式角色读取和个人任务授权已实现。
- 网关分三把受限密钥覆盖215个实际员工路由，每把最多100个。没有all-scope、预览、旧派单或客户接口授权。密钥及完整手机号未写入Git、前端JSON或验证文档。
- 无后台角色仅访问逐任务授权接口。上传按本人和本工单授权，已授权的附件返回临时签名链接。
- 生产主应用只提供HTML，JS/CSS位于正式CDN。入口从主应用当前HTML识别严格限定的本应用版本资源，刷新检查版本，保留最近两版。生产HTML路径缺失的首轮问题已修复并增加回归。
- HTTP状态和耗时日志保留，停止记录请求及响应正文，避免验证码和会话写入日志。

## 验证证据

44项相关服务及认证/入口HTTP回归通过，双端类型、Oxlint、登录CSS、来源检查、Nest217与Vite6457通过。手机入口服务端类型、静态检查和Nest18构建通过，主应用业务模块实际Nest DI通过。

隔离真实页面验证手机号输入、验证码请求、倒计时、错误码反馈及原工单任务参数保留。正式匿名页面200且不跳平台登录，session接口200返回enabled=true/authenticated=false，未登录工单接口401，错误Origin403，无效手机号400。直接持网关key却没有员工会话访问主应用本人任务仍401。飞书UA的正式链接302保留原任务和参数。该项是服务端分流测试，未使用真实飞书容器冒充验收。

正式页面320/390/430三宽度均无横向溢出，验证码与登录按钮48px，仅显示手机验证码入口，没有豆包或飞书登录选项。正式UI版本66fb34de441fdcad522c与53dc580资源一致。详见production-checks.json、bridge-no-session.json、ui-production-manifest.json、ui-production-results.json和final-tests.tap。

## 尚未验收

苏柳方正式人员档案reczz28ixB2X0ZSo的电话为空，生产SQL缓存及实际受权人员详情接口均已核对。未猜填手机号、未向其他人员发短信。本轮没有真实短信发送或手机实收，登录后生产本人办理、实际附件和实体手机及真实飞书容器接力尚未完成。需要本人提供可用手机号，登记到正式人员源后再按真实验证码验证，不能用隔离验证码或签造会话替代。

本地总基线、共享入口、系统链接和外部流转HTML已同步。WorkBuddy在线副本实际跳到登录页，未取得编辑会话，未同步。沿用全量data-flow-closure第05票，尚未将整票标记完成。
