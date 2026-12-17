# Backend status — debug info gating

## Backend files changed

- `server/modules/delivery/debug-preparation.ts` — shared preparation missing/complete helper and external-owner check.
- `server/modules/delivery/debug-readiness.service.ts` — operator is part of readiness after project/subsystem checks.
- `server/modules/delivery/debug-task-notification.service.ts` — persistent `debug-info` outbox, PM fallback routing, association URL card, and pending association address refresh.
- `server/modules/delivery/legacy/modules/ticket/debugging-transfer.service.ts` — complete/incomplete transfer notification branch.
- `server/modules/delivery/legacy/modules/ticket/delivery-fields.service.ts` — address change triggers association-card refresh without execution-card duplication.
- `server/modules/delivery/legacy/modules/ticket/subsystem-association.service.ts` — external-owner PM read/edit fallback and completion notification.
- `server/modules/delivery/project-association.controller.ts` — association-scoped operator save endpoint.
- `server/modules/delivery/project-association.service.ts` — required/persisted operator, expanded association access/response, operator save endpoint, and gated direct-debug completion.

## Tests changed

- `.scratch/debug-info-gating/backend.test.cjs`
- `tests/debug-approval-readiness.test.cjs`
- `tests/debug-approval-readiness-integration.test.cjs`
- `tests/debugging-transfer.test.cjs`
- `tests/delivery-project-association.test.cjs`
- `tests/subsystem-association-backend.test.cjs`

Existing fixtures were updated for the now-required operator field and extended to cover the new notification behavior. No client file was edited by this backend slice.

## Concurrent worktree changes observed

- `client/src/delivery/ProjectAssociationPage.tsx`
- `client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel.tsx`
- `client/src/delivery/legacy/pages/m/components/DebuggingOperatorInfo.tsx` (deleted)

These are frontend-slice changes already present in the shared worktree. Backend validation did not modify or revert them.

## Uncertainties and boundaries

- Integration resolution: preparation-only snapshots remain editable; actual execution records, legacy execution procedures, checkin/checkout records, and real drafts lock operator editing. The independent review covers this distinction.
- External-owner fallback requires a nonempty `projectManagerStaffId`. The implementation does not invent another receiver when that field is absent; transfer is still persisted but no preparation card is enqueued.
- The old debugging execution operator endpoint remains for compatibility; this backend does not call it from the association page.
- `projectManagerStaffId` remains the existing address-derived manager target. No new field was added.
- Real Feishu delivery, real employee/H5 handoff, production resources, and a physical device remain outside this isolated backend verification.
