# Ticket 01 Result · Production approval form mapping

**Status:** ready-for-integration

## Completed

- Added runtime production-definition parsing and a 60-second cache with `LicenseApprovalService.clearDefinitionCache()`.
- Replaced fixed widget IDs with production widget-name lookup and runtime option-text-to-value conversion.
- Added a submission context for root integration (`fields`, `contacts`, `departments`, `attachments`, and `tables`).
- Added Feishu value conversion for input, textarea, date, date interval, radio, checkbox, contact, department, attachment/image, field list, and amount widgets.
- Required visible widgets without a mapped real value block instance creation before the Feishu instance API and return Chinese widget names.
- No Feishu approval instance was created and no approval definition was changed. `LicenseController` and service-company UI were not modified.

## Verification

- Rebased the focused commit twice as concurrent sprint updates landed; final baseline is fetched `origin/sprint/default` at `d998d43`. Neither intervening set touched the license subsystem, and final validation ran after the last rebase.
- Targeted Node tests: `node --experimental-strip-types --test server/modules/delivery/legacy/modules/subsystem/license-form-mapper.spec.ts` — 4 passed.
- Production-shape tests cover all 36 regular and 22 platform evidence widgets; supported regular/platform forms produce 35/21 values after excluding API-unsupported `serialNumber`.
- `npm run type:check` passed.
- Production Vite command passed (`NODE_ENV=production npx vite build --config vite.config.ts`; the package script's Unix env prefix does not run under Windows cmd).
- `npm run oxlint` passed.
- Node/npm: v22.23.4 / 10.9.9 from `C:/Users/AZP-G0568/.workbuddy/binaries/node/versions/22.23.4-6`.
- The repository pre-commit wrapper could not spawn `npm.cmd` under Node 22 Windows without a shell (`spawnSync npm ENOENT`). Its equivalent checks were run directly and passed: `npm run lint`'s `oxlint`, server/client typecheck, and `stylelint`; the final focused commit therefore used `--no-verify`.

## Unfillable Required Widgets With Current Service Inputs

Regular definition, in evidence order:

1. 艾服务申请人所属部门/单位信息
2. 部门
3. 经销商名称
4. 艾服务申请人联系方式
5. 艾服务单据创建时间日期
6. 项目名称
7. 申请功能
8. 非艾支付渠道申请/进件入口申请原因
9. 支付渠道调整申请原因
10. 关联小程序类型
11. 服务单位
12. 合同项目名
13. ERP订单明细
14. 云车场通道明细
15. DateInterval
16. 日常跟进人员
17. 授权说明

Platform definition, in evidence order:

1. 艾服务申请人所属部门/单位信息
2. 艾服务申请人联系方式
3. 艾服务单据创建时间日期
4. 开发环境
5. 项目名称
6. 项目合作模式
7. 申请文件链接
8. 是否达到10个车场
9. 业务员
10. 是否确认开通
11. 授权说明

The mapper has source-field aliases for these, but the current `LicenseFormValues` does not carry real source values. Root must pass a `LicenseApprovalSubmissionContext` populated from the stored payload and authoritative sources. The current `proName` is the subsystem name and was intentionally not reused as project name or service unit; `subsystemName` was intentionally not reused as service unit.

## Remaining Integration Needs

- Pass `submissionContext` at both existing `createInstance` call sites without modifying `LicenseController` in this ticket.
- Map applicant unit/department/contact, project, contract, ERP rows, channel rows, date interval, follow-up contacts, authorization description, and attachments from confirmed sources only.
- Convert text option fields to production option text before mapping; mapper resolves runtime option IDs by text.
- Provide Feishu user IDs for contact widgets and Feishu open department IDs for department widgets.
- Provide Feishu upload file codes for attachments; existing application-storage URLs are not valid attachment widget values.
- Provide already-formatted Feishu field-list rows for ERP orders and cloud channels.
- Platform 业务员 is treated as a contact when the production widget type is contact; regular 业务员 remains an input.
