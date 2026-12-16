# Ticket 02 validation record

Date: 2026-12-16 11:08 Asia/Shanghai. Branch: `feat/service-company-directory`. Initial base: `5236775a2335adf102d46c3cfc30bad018c98cf8`. The branch was rebased onto unrelated default-branch update `1821a4e447f1b92cad9628c3eb7192407cd37f64`; the complete validation chain was rerun on the rebased feature commit.

## Scope

- Implemented a server-side read-only adapter for the legacy 9527 `POST /api/admin/license_apply/get_company_list` contract and its real `company_list[].name` response shape.
- Added the admin-only endpoint `GET /api/delivery-migrated/software-licenses/service-companies`.
- Submission validates the selected company against a fresh directory response before attachment verification, subsystem resolution, database write, or approval creation.
- Approval relaunch validates the persisted historical company against a fresh directory response before creating another instance.
- The frontend loads real options only, supports search, explicit clear, loading, source/count/status text, and retry. There are no hardcoded production options or fallback company list.
- `AISERVICE_LICENSE_COMPANY_BASE_URL` configures the server-side base URL. The default is the documented `http://10.12.1.80:9527/api`.
- `AISERVICE_LICENSE_COMPANY_TIMEOUT_MS` configures the server-side timeout. The default is 8000 ms.
- `AISERVICE_LICENSE_COMPANY_TOKEN` is optional and server-side only. When configured it is sent as the legacy `X-Token`; it is never exposed to the client.
- No license approval mapping code was changed. No production write, publish, push, or mouse/focus automation was performed.

## Automated validation

Commands used Node/npm from `C:/Users/AZP-G0568/.workbuddy/binaries/node/versions/22.23.4-6` (Node 22.23.4, npm 10.9.9). The table records the final post-rebase run.

| Check | Command | Result |
|---|---|---|
| Targeted server adapter/controller tests | `node --test tests/license-service-company-directory.test.cjs` | 5 passed, 0 failed |
| Server typecheck | `npm run type:check:server` | Passed |
| Client typecheck | `npm run type:check:client` | Passed |
| Production client build | `$env:NODE_ENV='production'; node node_modules/vite/bin/vite.js build --config vite.config.ts` | Passed |
| Oxlint | `npm run oxlint` | Passed, quiet output |
| Whitespace check | `git diff --check` | Passed |

Tests cover real `{ company_list: [{ name }] }` parsing and trimming, duplicate names, blank names, missing `company_list`, empty directories, HTTP failure, timeout/connection mapping, fresh-directory stale-selection rejection, request body `{}`, configured base-URL joining, and server-only `X-Token` behavior. A source-order test also verifies directory validation precedes both submit writes and relaunch instance creation.

## Real directory connectivity

One read-only directory probe used the documented endpoint and empty body `{}` at 11:05 Asia/Shanghai:

```json
{
  "url": "http://10.12.1.80:9527/api/admin/license_apply/get_company_list",
  "method": "POST",
  "bodySent": {},
  "error": "TimeoutError",
  "message": "The operation was aborted due to timeout"
}
```

No company options were invented from this failure. The endpoint remains an integration blocker until the application environment has a reachable internal route/gateway and, if required, a valid legacy login token.

## Remaining integration needs

1. Configure the production server base URL with `AISERVICE_LICENSE_COMPANY_BASE_URL`, retaining `/api` when using the known legacy path.
2. If the reachable endpoint still requires legacy authentication, provision `AISERVICE_LICENSE_COMPANY_TOKEN` through the production secret/configuration channel.
3. Re-run directory read from the deployed application identity and complete real user validation of load, retry, selection, clear, stale-name submission rejection, save/read-back, and relaunch.
