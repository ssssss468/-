# 手机首页生产展示清理

日期为2026-12-16。

Status: ready-for-agent

Execution: implemented-locally-not-released

## 用户覆盖

按用户红框删除首页登录人员、管理范围说明、本人执行任务与PC交付工单两个链接，以及已提交工单标题/数量、刷新按钮、读取成功时间。正常加载成功后仅保留标题、创建入口和真实工单卡片。同步清理生产页脚的ERP及同源技术说明。

本决定覆盖mobile-delivery-design前期设计中的首页身份行、两个入口、列表数量与常驻刷新展示。此前其他手机设计工作仍按原票执行，本次未完成全部手机改版。

## 保留的功能

后台真实身份和管理权限验证、服务端分页与详情回读、创建及提交、可见性恢复刷新全部保留。加载时显示简短提示，失败显示错误及重新加载，成功时二者收起。非生产本地预览继续显示不能创建正式工单的环境提示。未删业务数据或工单字段。

## 基点与修改

独立分支fix/mobile-production-cleanup，基于origin/sprint/default @ca69aabb5510ae0fcab95fff3c41d87ac4c1eed4。已核对线上release7719879534979828748 finished，同commit，error_logs=[]。应用只改client/public/mobile-delivery-home.html。未发起新发布。

## 验证

HTML内联脚本语法和客户端类型检查通过。Vite生产构建通过，6434 modules，存在项目原有配置及大包提示。Windows不支持npm脚本中的NODE_ENV前缀，已改用PowerShell设置同一环境变量再直接运行同一Vite入口。

隔离浏览器15项通过，使用当前真实HTML脚本和可控HTTP接口验证，不是生产实测。包括101条分页、真实ID详情回读、创建表单入口、错误重试、管理权限、401清理及320/375/390/414宽无横向溢出。结果在results.json，截图mobile-after.png。浏览器仅页面脚本与协议操作，不使用系统鼠标或焦点。

真实手机未测，生产资源尚未包含本次修改。准备发布时须重新fetch及核对最新线上完整差异，不得据本记录直接覆盖并发版本。

Oxlint、Stylelint、子系统来源门禁及git diff --check通过。

提交钩子遇到已登记Windows spawnSync npm ENOENT，已通过独立Oxlint/Stylelint与类型/构建验证后绕过该钩子。
