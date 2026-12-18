# 发布前核对

2026-12-16。开发基于线上release7719762543397162252 finished @8f5d7b9/main60d200d，随后合入默认分支文档提交6c8ff75。未覆盖已上线修改重提、幂等、owner、授权结果或其他并发功能。

工程检查见final-checks.json：双端类型、canonical11、approval18、cloud9、results、attachments-source、closure、inputs、approval-inputs、subsystem-source、定向lint和Nest/Vite全部通过。另在提交前实际执行全局Oxlint和Stylelint，均exit0。独立真实方法10/10通过。

整合用户DOM见latest-qa/verification.md，15个产品源指纹无变化；4条申请、3条结果、3条重提及7次Lark响应仅在隔离边界。原始JSON/图片均保留本地，仓库仅存报告、源指纹与summary，避免重复大状态快照。

正常git commit已实际尝试，Windows hook在spawnSync npm时报ENOENT，尚未创建该次提交。上述相同检查工具已手工完整运行；后续仅对本次提交临时设置仓库自带SKIP_GIT_HOOKS=1，跳过失效启动器，不修改hook、不关闭其他会话检查。

生产发布后须复查真实资源commit、申请字段阶段、SDK部门openID、缺项预检和目录来源状态。真实审批实例、企业审批人、有效授权文件及软件生效不由隔离测试代替。
