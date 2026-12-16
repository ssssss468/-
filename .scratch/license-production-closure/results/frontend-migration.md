# 最新发布树前端迁移

2026-12-16，基于 HEAD 715eb980d824fc0ed7b04b5ff3062e7a0aba3160。交付 agent 本轮产品改动仅三个文件，无提交、发布、生产写入或通知。

## 验证

- `node_modules/@typescript/typescript-win32-x64/lib/tsc.exe --noEmit --project tsconfig.app.json`：exit 0。
- Node 22.23.4 运行三文件 oxlint `--quiet`：exit 0。
- 已读回同树 controller 的 cloud-channels 与 checkedSources，真实ID协议一致。
- 独立DOM验收接力见 `../latest-qa-handoff.md`。上述仅工程检查，不宣称真实角色/生产外部来源已验收通过。

## SHA256

| 文件 | SHA256 |
| --- | --- |
| LicenseCreateForm.tsx | BBF4036AFBF4F8403772A7D1EFC06218CB7CB461248283D178605CBD18906C1D |
| LicenseApprovalFields.tsx | BFF16B690823608A5F621ACD2E542B12DA8E8EC446D997294DE2862CCD0E9A33 |
| LicensePage.tsx | 522C9F8909D0CCE28800DC6A64276036D6663589A2E5209F03D3E3F30B2A1299 |

## 集成边界

保留新发布的initialValues、request_id、原编号重提、办理授权及授权结果。延期正式Base多选、云通道真实ID多选替代手填，预检前清理来源控件和旧覆盖别名；后台仍负责来源重查。详情按保存值显示功能/日期/部门/明细，动态目录字段保留label与ID，Asia/Shanghai日期。具体用户用例已落独立QA交接，root统一更新外部HTML与基线。
