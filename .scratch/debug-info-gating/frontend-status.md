# Debug info gating frontend status

Date: 2026-12-17  
Scope: frontend/H5 slice only  
State: implemented and locally verified; not committed, pushed, published, or production-verified

## Changed application files

- `client/src/delivery/legacy/pages/m/components/DebuggingExecutionPanel.tsx`
  - Removed the embedded subsystem panel and operator editor, plus their guard and saving state.
  - Added preparation completeness based on nonempty project ID, at least one selected subsystem, and nonempty operator info.
  - Added an amber missing-item notice and full-width association-page route.
  - Kept draft saving available while preparation is incomplete; gated depart, sign-in, task completion, receipt, and temporary checkout.
  - Directed receipt and sign-in preparation feedback to the association page while preserving approval/ParkCode feedback.
  - Removed all H5 calls to the old mobile operator endpoint.
- `client/src/delivery/ProjectAssociationPage.tsx`
  - Added required operator input to pending association completion and sent trimmed `operatorInfo` in the `/complete` body.
  - Shows the saved operator after association completion.
  - Consumes optional `operatorInfo`, `canEditOperator`, and `externalDebugProviderMode` from the association GET response.
  - Uses `PUT /api/delivery-migrated/project-association/:id/operator-info` with `{ revision, value }` when `canEditOperator` is true.
  - Handles operator revision conflicts and refreshes association, ticket, mobile, delivery-fields, and debugging queries.
  - Shows project-manager-on-behalf copy only when `externalDebugProviderMode` is true.
  - Keeps association completion read-only when editing is not exposed.
- `client/src/delivery/legacy/pages/m/components/DebuggingOperatorInfo.tsx`
  - Deleted; there are no remaining references.

Changed evidence files live under `.scratch/debug-info-gating/`.

## Assumptions and contract notes

- Preparation completeness mirrors the backend helper's three fields: project ID, selected subsystem IDs, and trimmed operator info.
- Draft progress remains saveable while preparation is incomplete so users do not lose in-progress task data. Completion-style actions remain blocked.
- The integrated backend exposes `operatorRequired`, `operatorInfo`, `canEditOperator`, and `externalDebugProviderMode`. The association page uses the association-scoped `{revision, operatorInfo}` PUT contract.
- A completed operator becomes read-only unless `canEditOperator` is explicitly true. If the backend chooses to expose edits after the first save, it must return true; the frontend already supports that.
- Existing mobile controls use `min-h-11` or equivalent. Existing mobile width, wrapping, accessibility labels, readonly displays, history, and submission validation were retained.

## Verification boundary

- Client typecheck, changed-file lint, production client build, and 22 isolated actual-component DOM checks pass.
- Real-device verification, production verification, and a visual 390 px browser overflow check were not performed.
- The backend/server slice is being changed by another agent and was not modified or validated as part of this frontend handoff.

