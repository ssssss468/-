# 软件授权发布与生产复验

2026-12-16，Asia/Shanghai。

- 本批release7719783690804939802 **finished**，commit9456e40e0235da076d167ee3d7adb654cf64e1df，error_logs=[]。正式资源5项按该commit读取，均HTTP200。
- 后续release7719786702973897665 @5bd7a30已包含本批；14:45 fetch核实9456e40为最新正式main66bd5d9祖先，授权前后端、共享定义无差异。其他会话正在发布独立施工增量，本轮不再次发布其代码。
- 最终文档收口时再次fetch：正式main已前移ec7a23a，默认分支82980ea，均保留本批；9456e40至正式main的差异中没有软件授权文件。此次只补交生产验收文档，不重复发布并发功能。
- 真实0/1/2审批字段接口返回常规41、特批41、平台31个申请人可写字段，名称路由正确，授权说明及平台日常跟进等后续字段未前置。
- 真实部门查询从400恢复为HTTP201，返回1个SDK真实openDepartmentID选项“数字化部”。实际生产页面切换平台、选择内部人员、搜索并选择该部门成功；后续字段0，单位输入未禁用。未填写其他业务资料。
- 实际生产点击提交后列出缺项，submit请求0；直接不完整预检400。14:43只读SQL核实生产申请总数0。没有创建生产申请、审批实例、授权结果或通知。
- 0.0.10于12:36发布；真实tenant scope approval:approval:readonly与approval:instance均grant_status=1。部门适配不需要再次扩大通讯录详情权限。官方附件权限核对见approval-upload-scope-check.md，未用虚构生产文件探测成功。

## 尚未通过的外部与实单边界

单位目录HTTP200但source=unavailable、items=0，不算外部取数成功；页面允许真实单位全称输入，未默认公司。真实正式Base子系统的云通道请求客户端45秒超时；线上app_server日志明确503“云车场通道读取超时（8秒）”，trace_id=881c8f5e663904cb40a046ab467c30a7。没有提供假通道ID或用其他目录代替。

生产没有可复用申请，尚缺一条明确的真实业务申请资料（适用设备MAC、真实联系/单位及所需文件等）；企业审批人实收办理、真实授权文件和外部软件生效未实测。隔离4条申请/3条结果/7次Lark响应不能关闭这些边界，原15—19票不据此全部关闭。

14:41检查总基线在线节点，实际重定向WorkBuddy登录页，未写在线副本。本地基线、维护记录、研发交接和外部流转HTML由本轮更新；不将在线同步写为完成。

## 验收证据

工程全部通过：双端类型、全局Oxlint/Stylelint、Nest/Vite、canonical11、approval18、cloud9及其余授权回归。独立真实方法10/10；新整合DOM含原编号修改重提、幂等、owner、部门、来源反覆盖、文件/平台结果、刷新和PC/375，15文件无漂移。见final-checks.json、latest-independent-review.md、latest-qa/verification.md与summary.json。

生产原始JSON在主集成历史树ais-license-complete的同名目录results/final-production-readback.json和production-dom-department.json；其Cookie/密钥未写入证据。原始隔离JSON/图片保留本地，未全部入库。
