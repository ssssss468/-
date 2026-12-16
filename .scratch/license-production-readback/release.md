# License production release readback

2026-12-16.

- Release: `7719755177763917057 finished @58b467f6e037c5a03f89cbaf99fa7998f78bf116`, `error_logs=[]`.
- The production page loaded a JavaScript bundle for the exact release commit.
- Configuration and license list read-only requests returned HTTP 200/201.
- `GET /app/app_17jva2s4uvj/api/delivery-migrated/software-licenses/approval-options?apply_type=0|1|2` returned HTTP 200 with 50, 50, and 36 live approval widgets respectively.
- `GET .../software-licenses/service-companies` reached the application but the legacy 9527 directory still timed out; production observed HTTP 503 after the configured 8-second timeout and the browser request also timed out on a later probe.
- The verification used authenticated page-context requests only. It did not create a license application, approval instance, ERP write, attachment, notification, or authorization code.
- Files: `production-api.json` contains compact widget/readback evidence; `performance.json` contains response statuses and durations.
