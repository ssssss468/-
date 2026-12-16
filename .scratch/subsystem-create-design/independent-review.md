# 独立审查

2026-12-16。只读审查core、templates及history三棵树，未修改业务文件、未发布、未请求生产写入。

## 已复现问题

### P2 已提交模板投影保留了新分类的残余错误

定位为templates树`shared/delivery-source/debug-template-state.ts`第25行。

已提交回单走历史模板投影时，代码恢复了旧photoCategories并移除软件系统错误，但没有移除新分类传播出的“缺少明确的影像执行分类”。用现成编译产物构造旧回单、旧出入口分类、当前未知软件系统，调用applyDeviceTemplateView后，最终subsystemPhotoRules仍返回该错误，尽管实际历史类别已恢复为0。

影响为已提交记录和审核页出现不真实的缺分类警告，历史资料投影并未完全自洽。

最小修复为恢复历史类别后，按历史分类重新计算影像分类错误，保留项目归属/档案存在性等独立错误；补一条当前分类无效但历史提交分类有效的行为测试。

### P2 创建响应丢失后的恢复会被后续正常维护卡住

定位为core树`server/modules/service-center/subsystem-create.service.ts`第147行，strict参数使用`!job.recordId`。

已实际运行隔离复现。创建已经写入Base但返回丢失，job没有记录recordId。另一个正常维护动作将该新档案由待核实更新为已核实，然后同requestId重试。实际只有一条Base创建，但重试报“子系统创建资料与回读不一致”，不能恢复成功。ParkCode后续补齐也属于相同情况。

最小修复为区分“本次刚调用create”和“按稳定编号找回的已有记录”。刚写记录做完整初始字段核验，恢复时验证持久化请求绑定、原标识、编号、所属项目和创建身份一致，并允许后续核实状态/授权等正常变化。不能通过重置请求号或重复创建解决。

## 非阻断核对

- sysParam使用已有user_profile自定义类型，createdBy传actorId与现有schema转换相容。advisory lock使用参数化hashtext及事务锁，静态未见SQL拼接风险。当前测试替身串行事务不能代替生产实际数据库验证。
- 历史预留和创建共用同一持久化流水，reserveMany一批一事务，不再逐条事务。SDK batchGet明确automatic_fields=false，不指定field_names，返回正常业务字段以核对原值。
- history只准改编号和软件系统，执行计划、断点、原值重读、批量写后回读及定向恢复设计完整，20项现有隔离测试已独立重跑全通过。
- SDK batchUpdate不具备外部原子CAS。检查与写入之间仍有外部人工或其他应用并发窗口，不能把当前写前比较描述为跨Base用户的原子防覆盖。生产运行应如实记录这一限制，写后核对并保留冲突报告。
- 生产部署后宜先用一条受控新建或一条历史预留验证真实dly_sys_param事务、user_profile写入及角色，再开展大批处理。
