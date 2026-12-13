# Browser telemetry

The browser reports page performance and classified failures to the installation API. Reports include a build revision so operators can match failures to private source maps.

## Install collection

Run `install(base, revision, session)` in the Effect scope that owns the browser application. Supply the API base URL, the deployed revision and an effect that resolves the session's CSRF value. Provide the HTTP client in that scope.

Install once at startup. Closing the scope removes the listeners. The collector queues up to 32 observations and sends at most 16 per request.

## Where to make changes

[BrowserTelemetry.ts](src/BrowserTelemetry.ts) reports browser measurements through the app's API client. [Performance.ts](src/Performance.ts) collects web vitals. [Errors.ts](src/Errors.ts) reduces exceptions to categories and same-origin asset locations.

Keep page contents and raw exceptions out of reports. For source maps, set `REVISION` and a private `ERROR_MAPS` destination before running `pnpm --filter @envoyos/telemetry-browser upload-maps` at the repository root. The [publisher](../../scripts/fixtures/PublishMaps.ts) reads `dist/telemetry-maps/<revision>`. See [error reporting](../../docs/operations/errors.md).

## Check the result

Inspect `/telemetry/browser` in the browser network panel. A 401, 403 or 409 disables collection for this instance. Verify the session, origin and build revision. A 429 pauses submissions for one minute.
