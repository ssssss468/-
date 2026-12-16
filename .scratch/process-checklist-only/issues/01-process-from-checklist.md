# 01 施工过程只填写清单要求

Status: ready-for-agent
Execution: released-with-production-readonly-verification

**What to build**

PC/H5施工过程影像只显示真实清单的适用拍照项目，移除固定随工表和进度输入，提交也不再要求随工表。

**Blocked by**

None (can start immediately).

- [x] 随工表及完成比例、当日进度填写入口删除。
- [x] 正数且有拍照要求的清单条目逐项展示，零值/空项/免拍仍不展示。
- [x] 有效清单无过程项目显示空态，失败显示错误并阻止提交。
- [x] 随工记录为空不再阻塞提交，缺清单照片及其他适用资料仍拒绝。
- [x] 历史随工及进度数据保留，暂存重开、审核和只读兼容。
