# Debug info gating independent review

Date: 2026-12-17  
Reviewer: independent review agent  
Worktree: `C:/Users/AZP-G0568/.codex/worktrees/ais-debug-info-gating/aiservice-src`  
Branch: `codex/debug-info-gating`  

## Verdict

PASS after two reviewer patches.

The submitted implementation satisfies the main association, execution-editor, permission, preparation-card, address-refresh, historical-protection, approval, ParkCode, revision-conflict, and customer-evaluation boundaries. Two blockers were found and fixed during review. No commit, push, release, production request, or shared-workspace change was made.

## Review findings

### Blocker 1 — operator completion did not notify

The original `saveOperator` flow persisted and returned the revised ticket but never enqueued a debug execution notification when operator info was the last missing preparation field. A transfer could therefore route a preparation card, the provider or project manager could complete operator info, and all three preparation fields would be complete without an execution card.

Patch made:

- Added a revision-keyed, idempotent `enqueueExecution` transactional outbox method in `server/modules/delivery/debug-task-notification.service.ts`.
- After a successful operator save, `server/modules/delivery/project-association.service.ts` re-reads the saved row and enqueues/delivers an execution card only when the ticket is in the debugging node, is in `pending_subsystem` or `pending_debugging`, and project, subsystem, and operator fields are all complete.
- Extended `.scratch/debug-info-gating/backend.test.cjs` to assert the personal execution card, receiver, and revision-keyed sent job after operator completion. The isolated insert helper now supports the outbox conflict behavior.

### Blocker 2 — obsolete deleted-component test

`tests/debugging-operator-info-component.test.cjs` still loaded the deleted `DebuggingOperatorInfo.tsx`. Before deletion it failed all three tests with `ENOENT`, so any full-test run would fail even though the requested focused command excluded it.

Patch made:

- Deleted the obsolete component-only test. Replacement coverage for the moved operator editor and H5 preparation gating is present in the isolated backend and actual-component DOM checks.

### Non-blocking findings

- The branch is behind `origin/sprint/default` by five commits. The newer commits are the mobile administrator access work. Their changed application files do not overlap this feature delta at the merge-base name comparison, so this was not treated as a merge blocker. No rebase or merge was performed.
- Existing `.scratch/debug-info-gating/backend-status.md` still says operator save conservatively blocks any execution record, and `frontend-status.md` still says the backend does not expose `externalDebugProviderMode`. Both claims are stale. The implementation allows explicit preparation snapshots, blocks actual execution, and exposes the external mode flag. They were left unchanged because they are historical slice handoff notes.
- `externalInfo` and external completion can still expose an execution URL in the API response before preparation is complete. The H5 execution service and UI continue to fail closed for depart, sign, task, receipt, and temporary checkout until readiness passes. This does not send an execution notification and was not treated as a blocker.
- If an external debug assignee has no `projectManagerStaffId`, transfer still succeeds but does not invent a preparation receiver. The audit records the missing target. This preserves fail-closed routing rather than guessing an address-derived manager.
- The old debugging execution operator API remains for compatibility, but no H5 execution component references or calls it. The association frontend uses the requested `PUT /project-association/:id/operator-info` body shape `{ revision, operatorInfo }`.

## Contract review

- Association completion requires a nonempty trimmed `operatorInfo` only for `dispatchMode !== 'none'`, enforces the same 2000-character bound as the standalone save, persists it with the project in one transaction, and advances revision once.
- The association operator endpoint requires operator info, checks ticket type and dispatch mode, allows only the intended preparation phases, rejects any actual execution record, locks the current debug assignee across the transaction, and uses revision, node, status, and conditional revision checks.
- Internal assigned debug staff, the project manager for an external assignee, `aiservice_admin`, and `delivery_manager` can write operator info. An external provider engineer cannot. The association read path permits the same fallback so the authorized operator page can load.
- The transfer path sends a normal execution notification only when preparation is complete. Incomplete transfers enqueue a `debug-info` preparation card to the new internal provider or to the current `projectManagerStaffId` for an external provider. Delivery revalidates the current assignee, external mode, PM target, active person, Feishu binding, and remaining fields before sending.
- Address change while `pending_project` increments the association card sequence, updates the current grid identity, sends a new UUID-deduplicated address card, and logs success or failure. Normal execution notification paths remain separate.
- Subsystem completion sends an execution notification only after project, subsystem, and operator fields are complete. The reviewer patch adds the equivalent operator-completion path. Revision-keyed jobs prevent duplicate enqueueing for the same saved revision.
- The execution-record helper treats records carrying the explicit preparation marker as preparation-only, while actual departure, visits, receipt, customer acceptance, non-preparation drafts, checkin, checkout, and legacy procedures remain protected. Association editing follows the same distinction and actual drafts lock preparation edits.
- H5 debugging no longer embeds the subsystem association panel or operator editor. Draft saving can continue while preparation is incomplete, while departure, sign-in, task completion, receipt, and temporary checkout remain gated. Missing preparation guidance links to the association page.
- The association operator input has a label, 44px minimum height, 2000-character bound, error association, conflict refresh that preserves the user's in-progress text, and becomes read-only when the backend removes edit permission.
- No-debug and acceptance-only flows continue to omit operator requirements and debug notification gating. Approval and ParkCode checks remain ahead of formal execution actions. Customer evaluation receipt and QR paths retain their existing boundaries.

## Commands and results

Commands were run from the worktree.

1. `git diff --check` — PASS.
2. `node node_modules/oxlint/bin/oxlint . --quiet` — PASS.
3. `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json` — PASS.
4. `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.app.json` — PASS.
5. `node node_modules/@nestjs/cli/bin/nest.js build` — PASS; 222 files compiled.
6. `node node_modules/vite/bin/vite.js build --config vite.config.ts` — PASS; 6464 modules transformed. Vite emitted existing CommonJS/module-type, large-chunk, and ineffective-dynamic-import warnings. No build failed.
7. Requested focused command:

   ```text
   node --test .scratch/debug-info-gating/backend.test.cjs tests/delivery-project-association.test.cjs tests/debugging-transfer.test.cjs tests/debugging-transfer-pending-project.test.cjs tests/subsystem-association-backend.test.cjs tests/debug-approval-readiness.test.cjs tests/debug-approval-readiness-integration.test.cjs tests/debugging-operator-info.test.cjs tests/delivery-operator-required.test.cjs
   ```

   Final result: 108 tests, 108 passed, 0 failed, 0 skipped.

8. Started `.scratch/debug-info-gating/fixture.cjs`, ran `node .scratch/debug-info-gating/dom-runner.cjs`, then stopped the fixture. Result: PASS; 22 actual-component checks across debug missing/complete and association complete/edit/conflict/readonly.
9. Before deleting the obsolete test, `node --test tests/debugging-operator-info-component.test.cjs` failed 3 of 3 tests because its source file had been deleted. After deletion, the final focused suite above passed and the obsolete path no longer participates.

An intermediate reviewer run failed one TypeScript projection check and one new outbox assertion. Both were corrected before the final run. The final post-patch static and focused-test sequence passed.

## Accepted verification boundaries

- Verification is isolated. It does not exercise a real browser, physical phone, Feishu delivery, real employee login relay, provider organization, production resources, or production business writes.
- The DOM check uses an actual built component tree in JSDOM, not visual rendering on a real device.
- Notification tests use fake Feishu and identity clients. Persistent outbox retry behavior is covered structurally and by existing fixtures, but live retry timing is not observed.
- The external transfer response URL boundary and old operator API compatibility are noted above, not exercised through a live external provider.
- Production release status and real-device behavior remain unverified.
