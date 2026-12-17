# 客户评价二维码展示及图片复制验收

2026-12-17。用户截图施工客户评价页要求展示二维码及复制图片，调试同步。工作树C:/Users/AZP-G0568/.codex/worktrees/ais-customer-rating-qr/aiservice-src。

## 实施

共用CustomerEvaluationQr显示240px PNG、44px复制按钮与状态反馈。同步从既有PNG数据生成ClipboardItem并写入剪贴板，避免异步网络取图及复制链接代替图片。复制失败或不支持时提供PNG下载。施工步骤内容前移至暂存历史之前，施工及调试已有二维码在评价后仍展示。PC/手机及原施工弹窗共用。客户URL、token和生成时机沿用原规则，原固定码未更换。调试首次二维码仍在回单提交后生成。

## 验证

实际React组件和真实qrcode生成器，API与剪贴板写入为隔离边界。浏览器DOM操作16组检查通过，包括施工及调试待评价/已评价/只读、320/390/1440宽度、PNG类型及签名字节、拒绝/不支持回退和无token状态。施工原提前生成动作一次成功，调试无回单显示原等待提示。已有token场景无业务POST。见browser-results.json及round-02.mjs。

施工客户评价服务13场景通过，包含固定token退回重提、提前生成不流转、提前评价拒绝及冲突保护。调试客户评价页面13检查通过。前后端类型、全仓Oxlint、正式来源及差异检查通过，Nest220与Vite构建通过。构建保留既有配置和包大小提示。

两项旧脚本未通过，不计入验收成功。construction-upload-save第二测试在SDK动态导入处报undefined，debugging-inspection-service报非执行人员403。未修改的线上基线b516b6a也同样失败，分别保留baseline-upload-tests.txt与baseline-debugging-failure.txt。本次未改其服务或上传逻辑。

## 发布核对

线上基点release7720100272559508457 finished @181ee730f9ef23b96ec532adf549bf3e80b39586。发布候选1a88015仅新增共用二维码组件并修改两个执行面板，保留子系统弹窗、验收样式、调试转派及并发已上线功能。完整应用源码差异见release-diff.txt。

最终release及正式复验见release.json、production-resources.json、production-dom.json及production-before/after.json。实体手机剪贴板及实际外部应用粘贴未验，隔离成功不等于原生系统剪贴板验收。正式评价不代客户提交。

## 正式发布及复验

施工与调试客户评价二维码及图片复制已上线（2026-12-17）。施工客户评价二维码前移至暂存历史和底部操作之前，两端共用PNG展示及复制按钮，失败/不支持时可保存PNG。已有固定二维码在评价完成后继续展示，正式URL和token沿用原值；调试首次二维码仍按原回单后生成。release7720106275438218518 finished @1a880155b5505893f15ee7745e5edb834cf7d2ca，error_logs=[]。16组实际组件DOM、PNG签名/模拟复制/拒绝及不支持回退，施工评价13服务及调试客户页13检查通过，双端类型/全仓Oxlint/来源/Nest220/Vite通过。生产064共用执行页二维码及按钮在1440/390/320宽度通过，063/064/057前后revision和完整响应摘要一致，零生产业务写入或通知。手机专用入口短信登录阻塞，真机及原生剪贴板粘贴未验；两份旧上传/调试服务脚本基线同样失败，已留证，未计通过。在线基线微信登录未同步。证据ais-customer-rating-qr/aiservice-src/.scratch/customer-evaluation-qr/。
