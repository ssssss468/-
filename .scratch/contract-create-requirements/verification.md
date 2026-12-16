# 验证记录

- 生产修改前GET截图合同26376951-fa6b-4b87-9210-07bf5919d946/create-context返回400，同截图两条未细分错误，见production-before.json。仅读取，无建单/卡片。
- 真实ERP同步、合同上下文和创建服务用隔离持久化验证；7种未细分/缺失/未知值可正常读取销售员和已有字段，原始三项及验收null不补默认，正常建单pending_project/currentNode=null，并验证原有关联排队调用。隔离外部地址HTTP响应，不关闭应用校验。
- ERP来源、H5真实脚本及分页共13项通过；已核实来源不一致、伪造ERP身份、未审核、重复合同、未知HTTP失败等拒绝保留。
- 双端类型、Oxlint、来源门禁、任务动作回归通过；Nest174文件构建通过。Vite4914模块构建通过。
- 关联模块矩阵已落盘，ERP细分/调试分流/验收任务沿用票02，未声称已解决。

- 生产125合同create-context已GET200，销售员柳路、需施工、当前合同行debugMode=onsite回显，原始0/0/1与验收null保留；此debugMode为现有合同行值，不代表旧ERP粗值已能区分线上/线下。无生产建单与通知。见production-after.json。

正式发布release7719740595681578259 finished @806d234817a15a65b95fdcea21b3d26009ee55f9，error_logs=[]。唯一总基线v3.42正文、维护记录、外部字段流转HTML及工作区索引已同步。生产仅GET200回读；创建及关联排队在隔离真实服务中验证，不称生产完整流程验收。
