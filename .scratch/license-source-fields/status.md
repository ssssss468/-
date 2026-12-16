# License approval source fields · status

- Date: 2026-12-16
- Branch: `feat/license-source-fields`
- Base: `d03a922`
- Status: **Production integrated and published; complete real submission/relaunch acceptance remains open**

## Scope completed

- Added the read-only production approval-definition options endpoint and public widget projection.
- The license form now reads authoritative applicant/unit, channel reason, function, mini-program, ten-park, confirmation, and authorization-description options from the matching live approval definition.
- Added regular-only departments/dealer/follow-up fields and platform-only salesman, ten-park, confirmation fields; platform applicant/unit is text, matching the production control.
- Submission and relaunch contexts now pass the real applicant, unit, department, contact, ERP/channel, authorization, date, file-link, and platform fields.
- Existing platform account IDs are converted through the authorization mapping before approval creation; unresolved accounts are blocked instead of substituted.
- The approval mapper formats `fieldList` rows from real business values through the live definition's child controls and supports ERP/channel aliases.
- Shared validation accepts production label values for channel reasons while retaining compatibility with existing numeric values.

## Verification

- Mapper suite: 4 passed, 0 failed (`license-form-mapper.spec.ts`).
- License closure: passed.
- Server/client typecheck: passed.
- Oxlint: passed.
- Production server/client build: passed.
- `git diff --check`: passed after temporary files were removed.
- Isolated DOM validation: passed; evidence in `dom-validation.json`, reproduction in `dom-round-03.mjs`.

DOM checks confirmed the regular and platform layouts, production option labels, punctuation, visibility boundaries, missing-required errors, and zero submit requests in incomplete submissions. The isolated harness uses protocol/page-script operations only; no system mouse, focus, keyboard takeover, production write, publish, push, or Feishu instance creation was used.

## Evidence boundary

- `dom-validation.json` records the external read-only production evidence at `C:/Users/AZP-G0568/.codex/worktrees/ais-construction-exec-spec/aiservice-src/.scratch/data-flow-closure/results/approval-config-readonly.json`; both regular and platform definitions returned HTTP 200, code 0, and ACTIVE.
- External JSON is evidence only. Runtime form options come from the new live definition read endpoint.
- Local file URLs are not treated as Feishu attachment codes. Approval attachment codes remain an external integration boundary.
- No real production submission, relaunch, approval instance, ERP contract write, or complete real-user acceptance was performed.

## Integration notes

- New endpoint: `GET /api/delivery-migrated/software-licenses/approval-options?apply_type=0|1|2`, restricted to `aiservice_admin`.
- Relaunch uses the same context builder as creation, so existing records receive the production source fields when a new live definition is read.
- Temporary Vite/browser files were removed. Keep `status.md`, `dom-round-03.mjs`, and `dom-validation.json` as validation evidence.
- 2026-12-16 production release: `7719755177763917057 finished @58b467f`. Production static bundle, configuration, options/list, and `approval-options?apply_type=0|1|2` readbacks passed. No approval instance or business submission was created. Legacy 9527 company-directory connectivity remains a production boundary.
