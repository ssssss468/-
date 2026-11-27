# 演示写入与交接验证

2026-11-27 验证通过。使用现有 Base，服务应用为 `cli_a576adb79db8500b`，实际执行应用的 Service/Repository 和官方飞书 SDK，另通过 Playwright 验证本地前端流程。

## 通过的流程

| 验证项 | 结果 |
| --- | --- |
| 项目、运营方、联系人、服务商和服务人员新增 | 保存后真实回读通过 |
| 项目修改、默认负责人、服务商及联系人所属单位关联 | 回读值和关联名称一致 |
| 前端项目新增和编辑 | 页面保存并展示更新值 |
| 运营方 A 交接给 B，并结束指定旧联系人 | B 当前有效；A 和指定联系人在交接日前一天结束 |
| 当前名单与全部关系 | 默认名单仅 B；全部关系保留旧方及旧联系人 |
| 项目页的当前运营方 | 切换到 B |
| 前端办理交接 | 选择新方、填写日期与说明后完成，页面显示新方 |
| 无日期、非法日期、同一运营方、已结束关系重复交接 | 被阻止，未产生相应写入 |
| 演示范围保护 | 4 组测试通过：拒绝正式新增／修改、伪造标记及关联正式资料 |

演示标识：`【演示验证20261127-425206】`。集成测试项目记录 `reczz28ebbQnmBtN`；前端测试项目 `reczz28ebbLGYa5r`。保留演示记录，供后续检查，不纳入正式项目列表。

## 正式数据与权限恢复

- 写入期间强制开启演示限制，修改对象及关联对象均检查演示标记。
- 正式项目数量验证后仍为 19,656；抽查正式项目 `reczz28eFbVHimgH` 的完整返回内容前后相同。
- 用户授权的临时 Base 编辑权限已撤回，重新查询成员列表确认为 `view`。直接再次添加 view 不会降级既有 edit，因此采用移除该应用直接授权、再重新授予 view，并核实结果。
- 测试完成后 `AISERVICE_WRITES_ENABLED=false`，不开放正式维护。
- `base:record:create` 与 `base:record:update` 已由用户在开放平台开通。Base 资源权限仍为只读；未撤销用户开通的 API scope。

## 证据与复测

- 本地详细结果：`artifacts/demo-write-validation.json`，含演示记录 ID、检查项和完成时间。
- 前端交接截图：`artifacts/demo-handover-ui.png`。
- 纯规则测试：`node --experimental-strip-types --test tests/base-value.test.mjs`。
- 范围保护测试：先构建服务端，再执行 `node --test tests/demo-write-guard.test.cjs`。
- 真实集成测试：`tests/run-base-demo-validation.cjs`，默认禁止执行；必须明确设置 `RUN_AISERVICE_DEMO_VALIDATION=yes`，且真实服务身份需具备对应写权限。再次运行会新建独立演示资料，不重用正式资料。

这次验证覆盖本地运行的新版本与真实 Base，不代表妙搭云端预览或发布环境已经部署并验证。
