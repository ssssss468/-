# 发布差异核对

线上7719790282808380415 @8bf4ac74fd2a1c4bb8f76bc80dc550ac93ba3368。

拟发布82980ea45ab5e01eb36df0c607434d1ab729a2cc，包含全部线上祖先及已验证增量。

```
 .scratch/construction-cross-day-save/.gitignore    |   5 +
 .../browser-online-inspect.mjs                     |   3 +
 .../browser-online-record.mjs                      |   5 +
 .../construction-cross-day-save/browser-online.mjs |   7 +
 .../browser-production.mjs                         |  24 +++
 .scratch/construction-cross-day-save/checks.json   |  12 +-
 .scratch/construction-cross-day-save/doc-sync.json |  10 +
 .../construction-cross-day-save/h5-cross-day.png   | Bin 0 -> 34597 bytes
 .../construction-cross-day-save/online-sync.json   |   5 +
 .../construction-cross-day-save/pc-cross-day.png   | Bin 0 -> 40607 bytes
 .../production-after.json                          |  21 +++
 .../production-dom.json                            |  14 ++
 .../production-history.png                         | Bin 0 -> 38090 bytes
 .../production-readback.cjs                        |  30 +++
 .../release-create.json                            |  17 ++
 .scratch/construction-cross-day-save/release.json  |  25 +++
 .../service-results.json                           |   2 +-
 .scratch/construction-cross-day-save/spec.md       |   6 +-
 .scratch/construction-cross-day-save/sync-docs.cjs |  47 +++++
 .../construction-cross-day-save/verification.md    |   2 +
 .../dispatch-details-fixture.cjs                   | 158 ++++++++++++++++
 .../dispatch-details-verify.mjs                    |  78 ++++++++
 .scratch/pc-execution-h5-alignment/doc-sync.json   |   3 +
 .../issues/01-dispatch-in-details.md               |  64 +++++++
 .../issues/02-shared-execution-views.md            |  68 +++++++
 .../issues/03-cross-client-regression.md           |  32 ++++
 .../issues/04-storage-link-readback.md             |  16 ++
 .../live-assist-submit.json                        |  10 +
 .../live-final-candidate.json                      |  17 ++
 .../live-final-pc-process.png                      | Bin 0 -> 85166 bytes
 .../live-production-readback.json                  |  27 +++
 .../live-production-roundtrip.json                 |  19 ++
 .../pc-execution-h5-alignment/live-round-10.mjs    |  41 +++++
 .../live-upload-cross-client.json                  |  22 +++
 .../production-candidate-server.cjs                | 111 ++++++++++++
 .scratch/pc-execution-h5-alignment/spec.md         |  73 ++++++++
 .../sync-feature-docs.cjs                          |  63 +++++++
 .scratch/pc-execution-h5-alignment/verification.md |  29 +++
 .../verify-live-readback.cjs                       |  36 ++++
 .../m/components/AcceptanceExecutionPanel.tsx      |   4 +-
 .../legacy/pages/m/components/BriefingPanel.tsx    |   3 +-
 .../pages/m/components/DebuggingAssistPanel.tsx    |   5 +-
 .../pages/m/components/DebuggingExecutionPanel.tsx |   3 +-
 .../ticket-detail/ConstructionExecutionPanel.tsx   |   3 +-
 .../ticket-detail/DeliveryExecutionPanels.tsx      | 144 +++++++++++++++
 .../ticket-detail/DeliveryExecutionSnapshot.tsx    | 127 -------------
 .../pages/ticket-detail/TicketAttachment.tsx       |   7 +-
 .../pages/ticket-detail/TicketDetailPage.tsx       |   2 +
 .../legacy/pages/ticket-detail/TicketTimeline.tsx  |  39 +---
 client/ui-tests/shared-execution-375.png           | Bin 0 -> 35216 bytes
 client/ui-tests/shared-execution-fixture.cjs       | 201 +++++++++++++++++++++
 client/ui-tests/shared-execution.ego.mjs           | 172 ++++++++++++++++++
 ...2\247\345\223\201\350\257\264\346\230\216.html" |   4 +-
 ...240\224\345\217\221\344\272\244\346\216\245.md" |  11 ++
 scripts/check-task-actions.cjs                     |   6 +-
 shared/delivery-source/storage-url.ts              |  10 +
 tests/construction-upload-save.test.cjs            |  17 +-
 57 files changed, 1675 insertions(+), 185 deletions(-)
```
