# Backend verification — debug info gating

## Result

- PASS: server TypeScript check — `node node_modules/typescript-native/bin/tsc --noEmit --project tsconfig.node.json`
- PASS: Nest server build — `node node_modules/@nestjs/cli/bin/nest.js build` (222 files)
- PASS: Oxlint — `node node_modules/oxlint/bin/oxlint . --quiet`
- PASS: focused and adjacent regression tests — `node --test .scratch/debug-info-gating/backend.test.cjs tests/delivery-project-association.test.cjs tests/debugging-transfer.test.cjs tests/debugging-transfer-pending-project.test.cjs tests/subsystem-association-backend.test.cjs tests/debug-approval-readiness.test.cjs tests/debug-approval-readiness-integration.test.cjs tests/debugging-operator-info.test.cjs tests/delivery-operator-required.test.cjs`
- Test totals: 107 tests, 107 passed, 0 failed, 0 skipped.

## Covered behavior

- Project completion now requires trimmed `operatorInfo` (1–2000), persists it in the ticket transaction, writes a ticket log, preserves revision checks, and leaves direct-debug tickets at `pending_subsystem`.
- Direct project association no longer enqueues or delivers a debug execution notification.
- Subsystem association enqueues and delivers the normal execution notification only when the debug node reaches `pending_debugging` with the preparation gate complete.
- Internal transfer before completion uses a persistent `debug-info` preparation card. When the current debug owner is external (`provider_engineer` or has `providerId`), the card targets `values.projectManagerStaffId`.
- Complete transfers retain the existing execution-card behavior.
- Association GET now permits the current internal debug owner, the project manager fallback for an external owner, and managers/prior task members. It exposes `operatorInfo`, `missingFields`, and `canEditOperator`.
- `PUT /project-association/:id/operator-info` allows the internal owner, PM fallback, or manager; blocks the external owner; allows explicit preparation snapshots but blocks actual debugging execution records; and protects against stale revisions/phases.
- Readiness reports a missing operator after project and subsystem checks; historical execution remains protected.
- Service-address save during `pending_project` refreshes/resends the association card with the current address and current grid target.

## Validation boundary

- All checks used compiled production services and isolated in-memory fixtures. No production service, database, Feishu tenant, mobile device, or real user session was written or contacted.
- `npm` is absent from the current shell PATH, so direct Node entrypoints were used for the package scripts.
