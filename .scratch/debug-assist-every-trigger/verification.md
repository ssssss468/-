# 验证记录

双端类型通过，Nest174文件构建通过，12组真实服务/隔离数据库回归全通过。服务验证重复协助人每次新卡、与原调试人员同人连续两次新卡、全部uuid独立、旧revision拒绝、deliver重试已发任务不重复发送、原调试人员不变、转派通知保持独立。

ego-browser实际React页面DOM连续选择primary两次、helper两次，4个POST的revision为1/2/3/4，原禁用文案消失。没有干扰系统鼠标或输入。页面边界为隔离API，真实飞书发送另行登记。

## 生产发布及真实发送

全量分支两次部署失败，平台日志没有明确错误；未算上线。从最近成功线上版本origin/main bfc1308（与495185a内容一致）隔离cherry-pick本修复，release7719753087238409236 finished @6a80b488d8844a96156e50edb49210056106806b，error_logs=[]。其他会话授权改动保留原sprint/default，不随隔离版本发布。

生产页面与精确版本JS均200，新提示存在、旧禁用提示不存在。SC-202612-063实际原调试人与协助人均苏柳方，按真实认证接口连续提交两次，revision10→11→12，接收人员未改变。两条独立assist任务均sent、error=null，飞书messageId为om_x100b7d15612e38a4cffc99a180506a1和om_x100b7d157c8540b8df897223d28e117。证据见production-triggers.json、production-notifications.json。真实回执证明发卡成功，不代表接收人已读或已办理。

测试脚本第一次误把正常HTTP201当作失败，后经GET回读revision11确认提交已完成，没有重放该次提交，仅补跑第二次并独立核对两条sent。因此生产总计2次有效提交与2条卡片。

本地总基线与外部HTML同步，在线基线副本尚未同步。线上卡片跳转及实际协助办理不属于本次每次触发发送验证。
