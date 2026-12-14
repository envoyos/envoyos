# Investigate browser and server errors

Signed-in apps send browser timing and event counts to the API. Auth and Share skip the reporter. External error delivery starts only after you choose a destination. [Check the reporting mode](monitoring.md#choose-error-reporting) before looking for a missing issue.

## Configure reporting

Use a private project that accepts [Sentry envelopes](https://develop.sentry.dev/sdk/foundations/envelopes/). Set `ERROR_PROVIDER=sentry` and `ERROR_DSN` on the server, scheduler and workers through a protected environment file. Use the public-key DSN for that project. The endpoint requires HTTPS except on loopback. The browser never receives this value.

Set `REVISION` to the same immutable build identifier on each service and browser build. Set `ENVIRONMENT` to `development`, `staging` or `production`. Start Node with `--enable-source-maps` to use TypeScript coordinates in server stacks.

Restrict the project to operators. Configure a 30-day retention period at the destination or choose a shorter period that the provider supports. Verify that setting before enabling live reports. Set `ERROR_PROVIDER=internal` and restart the services to stop delivery.

Each event includes a built-in error category, release, app, environment, platform, a trace reference when available and at most one source location. Reports exclude exception messages, request data, URLs and nested error causes. Only unhandled defects at instrumented boundaries generate server issues. Permission denials and cancelled requests do not.

Internal reporting writes to local telemetry history. When a remote collector replaces local history, internal reports count as rejected. Choose a separate error destination to retain them.

## Publish private browser maps

Build both fixture apps with the same revision used by the server. Choose a private mounted directory outside any public web root. Run these commands as the account that owns the maps.

```sh
export REVISION=example-release
pnpm build:fixtures
ERROR_MAPS=/mnt/private/workspace-maps pnpm --filter @envoyos/telemetry-browser upload-maps
```

The build writes hidden maps without source text to `dist/telemetry-maps/<revision>/<app>/`. The upload command copies those maps to the mounted store with owner-only permissions. Mount the store read-only into the API service, check that its user can read the files and set `ERROR_MAPS` to the in-container path. Local servers default to `dist/telemetry-maps`.

The server resolves browser coordinates locally. It sends a source basename, line and column to the error project. If the map is missing, invalid or larger than 8 MiB, the report omits the filename and increments the unmapped counter. Keep maps until their release has left the rollback window. Remove expired releases from the private store.

## Instrument a static application

Call `install` from `@envoyos/telemetry-browser/BrowserTelemetry` in the app scope. Supply the API base URL including the app prefix, the revision and an Effect that reads the session's CSRF proof. Provide the returned `client` to the app's API constructor. At a route change, pass the start time from `performance.now()` to `navigation` after rendering. Pass `capture` to a React error boundary for caught render failures. The fixture integration in `fixtures/apps/Request.ts` covers both a direct API origin and a same-origin proxy.

The browser measures page load, navigation, API latency and supported Web Vitals. It reports resource failures, HTTP failure classes and uncaught exceptions. API errors carry the server trace ID when the response supplies it. The browser drops observations when its 32-entry buffer fills or delivery fails. Inspect `dropped()` locally. Requests use the app session and CSRF proof and contain at most 16 events. A stale revision returns 409. Reload the app to pick up the current build.

## Investigate a report

Filter by app, revision and fingerprint. Search the trace store using the trace ID. A browser exception links to the ingestion request. For API failures inspect the ingestion span's `browser.trace_id` attribute for the failed request. Sampling can omit a trace.

Each process limits delivery to 60 occurrences per minute and five per source group per minute. The reporter uses a bounded queue, a two-second transport deadline and a two-second shutdown drain. Inspect `platform_error_reports_total` by status. Repeated `rejected` events indicate delivery failures. Check the DSN, network and destination quota. Check map permissions and revision alignment for `unmapped`. The browser endpoint limits each app to 240 observations per minute per API process.

Run `pnpm exec vitest run apps/server/test/integration/ErrorReports.test.ts` to verify fingerprinting, private mapping and secret exclusion against a loopback receiver. The authenticated Chromium journey also checks a synthetic exception. Verify issue grouping and retention again in the selected provider before release.
