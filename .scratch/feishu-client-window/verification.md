# 飞书客户端群卡内嵌打开

正式发布7720243150115785946 finished，commit=30b8b94a1d4b3c2d82402cde4b233aaf12ee9363，error_logs=[]。正式HTML与bundle回读一致。

2026-12-17。修复群卡普通HTTPS链接在电脑端跳出客户端的问题。

所有通过DeliveryBotService发送或更新的主应用按钮统一生成multi_url。电脑链接为AppLink web_url/open，mode=window，内层保留主应用URL、工单参数和锚点。默认链接继续走现有员工入口转换。电脑或飞书容器进入员工门户后，前端回到主应用取得原生平台会话。窄电脑窗口仍按电脑识别，iPad桌面UA按触摸设备识别。

21项门户/身份/真实HTTP回归通过，双端类型检查和Nest221/Vite6464构建通过。卡片结构测试确认pc_url内嵌主应用、默认手机入口、参数完整、源卡片不被修改。

真实飞书桌面内嵌窗口及平台静默授权往返尚未实测，授权状态由飞书与妙搭平台决定。已发送旧卡片的静态按钮需更新卡片后才能采用新打开方式。本次未发送或更新生产消息。

曾因推送被并发更新拒绝后仍执行发布，误创建7720242551522429902，commit=b844aae，未包含本修复。随后合并并成功推送30b8b94，等待前一发布结束后另行发布，最终状态以发布记录为准。

官方依据

- https://open.feishu.cn/document/uAjLw4CM/uYjL24iN/mobile-app
- https://open.feishu.cn/document/common-capabilities/message-card/add-card-interaction/interactive-components/button?lang=zh-CN
