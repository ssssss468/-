# 01: 授权创建与来源失败准确恢复

Status: ready-for-agent
Execution: controlled-ui-passed

**What to build:** 申请人从实际授权列表进入创建页，改选可用档案后提示正确，合同失败能辨识并重试，弹窗不会误出现审核按钮。

**Blocked by:** None；不依赖真实服务单位/审批scope修好才能修复该界面行为。

- [x] 无映射→可映射真实结构子系统后旧错误清除，来源回填正确。
- [x] 合同HTTP失败显示错误，合法重试能加载。
- [x] 过期请求不能回写新结果：round21实际输入slow→fast，fast503先结束、slow200后结束，最新错误保留且旧选项未出现，正常重查恢复通过。
- [x] 创建弹窗没有同意/不同意，提交入口和关闭可用；真实提交仍受门槛阻塞。
- [x] 原LicensePage/Form DOM重演并回归三类型及附件。
- [x] 服务单位禁用和生产scope阻塞保留，提交不错误发送。

## Comments

2026-12-16已在root集成树复现前三个界面问题，截图results/license-ui-before-fix.png；当前执行者为授权工作组，补丁只动两个授权页面，不改root产品文件。
