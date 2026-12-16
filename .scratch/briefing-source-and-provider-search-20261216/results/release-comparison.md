发布已完成。

线上发布 release7719807167222959373 finished @f73c090a15c2a9b54e07ba49d5afbb3ac7a03712，error_logs=[]。

用户明确要求发布当前范围。调试真实文件未补齐，选项为空，明确指定调试人员的确认提交仍被有效资料校验拦截。生产API和页面资源只读回读通过，未写工单、未发卡。完整DOM办理与跨账号接力未测。在线基线副本未同步。

相对发布前线上24a5632的完整差异
```
 .../results/01-briefing-source-split.md            |  16 +
 .../results/03-provider-assignment-integration.md  |  28 ++
 .scratch/construction-global-actions/doc-sync.json |  10 +
 .../issues/01-unified-actions.md                   |  11 +-
 .../issues/02-integration.md                       |  11 +-
 .../production-064-390.png                         | Bin 0 -> 44368 bytes
 .../production-before.json                         |   8 +
 .../production-dom.json                            |  82 ++++
 .../production-journey.mjs                         |  17 +
 .scratch/construction-global-actions/release.json  |  25 ++
 .scratch/construction-global-actions/sync-docs.cjs |  22 ++
 .../construction-global-actions/verification.md    |   6 +
 .scratch/datetime-native/spec.md                   |   7 +
 .scratch/datetime-placeholder-overlap/.gitignore   |   1 +
 .../datetime-placeholder-overlap/doc-sync.json     |   7 +
 .../production-readback.cjs                        |  50 +++
 .../production-readback.json                       |  77 ++++
 .scratch/datetime-placeholder-overlap/release.json |  17 +
 .scratch/datetime-placeholder-overlap/spec.md      |   2 +-
 .../datetime-placeholder-overlap/sync-external.cjs |  11 +
 .../datetime-placeholder-overlap/verification.md   |   4 +
 .../verify-latest-release.cjs                      |  35 ++
 .scratch/remove-old-dispatch/verification.md       |   7 +
 .scratch/task-node-live/dom.mjs                    |   2 +-
 .scratch/task-node-live/sync-docs.cjs              |  34 ++
 client/public/mobile-delivery-home.html            |  15 +-
 .../entity-combobox/base-combobox-list.tsx         |  16 +-
 .../business-ui/entity-combobox/base-combobox.tsx  |   2 +
 .../entity-combobox/entity-combobox.tsx            |   3 +
 .../business-ui/entity-combobox/types.ts           |   5 +-
 .../business-ui/entity-combobox/use-fetch-data.tsx |  10 +-
 client/src/delivery/ProviderAssignmentPage.tsx     | 427 +++++++++++----------
 .../pages/ticket-detail/TicketDetailPage.tsx       |   2 -
 .../legacy/pages/tickets/DeliveryCreateDialog.tsx  |  11 -
 docs/delivery/construction-global-actions.md       |   2 +
 docs/delivery/provider-assignment.md               |  10 +
 ...240\224\345\217\221\344\272\244\346\216\245.md" |   4 +
 scripts/check-briefing-files.cjs                   | 103 +++--
 scripts/check-provider-assignment-search.cjs       |  57 +++
 scripts/check-provider-identity.cjs                |  21 +-
 server/modules/delivery/briefing-files.config.ts   |  29 +-
 .../delivery/provider-assignment.controller.ts     |  44 ++-
 .../delivery/provider-assignment.service.ts        | 109 ++++--
 server/modules/delivery/provider-search.spec.ts    |  40 ++
 server/modules/delivery/provider-search.ts         |  44 +++
 shared/provider-assignment.ts                      |   2 +
 tests/provider-grid-fallback.test.cjs              |  19 +-
 47 files changed, 1129 insertions(+), 336 deletions(-)
```
