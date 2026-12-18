# 正式H5薄入口源副本

本目录保留用户截图外层入口收口后的两个源文件，供当前Git仓库归档。实际文件位于以下旧文档目录。

`C:/Users/AZP-G0568/Documents/Codex/2026-12-01/https-akeparking-feishu-cn-wiki-xlccwoee6imfurkut1sca1skn7j`

- work/live-h5-entry.template.html为正式入口模板。
- work/build-construction-h5.cjs读取该模板并仅生成outputs/aiservice-construction-h5-flow.html。

主生成脚本不再注入旧施工/调试原型、浏览器演示身份及评审默认入口。执行时使用旧文档目录work下的脚本，脚本通过__dirname定位模板，支持--output参数用于生成临时验收输出。

流程与字段说明原文作为历史归档保留，当前业务规则以正式系统与总基线为准。来源及静态验证详见上级目录outer-entry-audit.md和outer-entry-verification.json。
