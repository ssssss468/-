# 01: 外部待办共同填写人员和调试交底并回填

**What to build:** 施工组成员从有效外部群卡选择外部人员和可信调试资料，确认后一次保存，完成页与重开显示实际结果，新调试任务沿同一工单读取资料。

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent
**Execution:** published; service-verified; production-resources-verified; production-business-not-tested

- [ ] 资料目录与初次确认的调试来源一致；预填有效选择，历史失效项只读并提示重选。
- [ ] 提交同时校验人员、资料、权限、待办和版本；不信任客户端URL。
- [ ] 事务内共同回填资料名称/URL与角色、日志、待办完成、个人通知；失败无部分写入或通知。
- [ ] 完成页/重开保留本次资料结果，手机及PC共用信息读取同一工单内容。
- [ ] 服务回归覆盖缺项、混用施工目录、冲突、重复、准入失效、回滚和绑定/未绑定账号。

