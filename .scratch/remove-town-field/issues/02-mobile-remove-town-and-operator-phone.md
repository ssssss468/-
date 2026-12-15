# 02: 移动端删所属镇／街道与运营方／使用方联系方式字段

**What to build:** 移动端交付工单（m/home）与 PC 口径一致地移除两字段：创建页删「运营方／使用方联系方式」输入框及其校验，提交体不再传 operatorPhone（服务端可选，缺省为空）；详情浮层删「所属镇／街道」「运营方联系方式」两行；镇街仍由服务地址识别推导（state 内部保留并随提交落库），页面无独立镇街展示。运营方／使用方信息（operator）保留。

**Blocked by:** None (can start immediately，与票 01 并行)

**Status:** done-merged-pushed (mobile commit aa3885d, JS_OK，operatorPhone 零残留，town 链路 7 处保留)

- [ ] 创建页无运营方联系方式输入框；地址识别流程不变，识别结果仍含镇街并正确提交
- [ ] 提交体不含 operatorPhone；建单成功且工单数据镇街落库正确
- [ ] 详情浮层两字段零出现；运营方／使用方信息行保留
- [ ] reset/重开表单状态清理无残留引用；JS 语法校验通过
- [ ] 与 PC 端字段口径一致（对照票 01 完成后的线上表现做一致性走查）
