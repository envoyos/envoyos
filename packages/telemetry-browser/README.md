# @envoyos/telemetry-browser

Private package. It reports web vitals, classified errors and API request histograms from Home, Console and Share to `/telemetry/browser`. The server side lives in [core/telemetry](../../core/telemetry/README.md). Reports carry the build revision, so operators can match errors to private source maps. They never include page contents or raw exceptions.

Apps do not import it directly. They render `BrowserTelemetry` from [@envoyos/react-host](../react-host/README.md), which loads this code after the app mounts.

## Wire it into an app

Two modules load with the app, so they count what happens before telemetry loads:

```tsx
import * as CaughtErrors from "@envoyos/telemetry-browser/CaughtErrors"
import * as Requests from "@envoyos/telemetry-browser/Requests"
import { Effect, Layer } from "effect"
import { HttpClient } from "effect/http"
import { createRoot } from "react-dom/client"

// Time every API request.
export const observed = Layer.effect(
  HttpClient.HttpClient,
  Effect.map(HttpClient.HttpClient, Requests.observe(Requests.page))
)

// Keep the render errors an error boundary caught. React reports them only to this callback.
export const root = createRoot(document.getElementById("root")!, { onCaughtError: CaughtErrors.onCaughtError })
```

After mount, `install(base, revision, session, Requests.page, CaughtErrors.page)` from `./BrowserTelemetry` starts reporting in the current scope. Closing the scope removes its listeners. The session effect supplies the CSRF proof. Share recipients have none and report without it.

## Delivery

- The collector holds up to 32 events and sends at most 16 per request. Every 5 seconds the request samples become one histogram per route and status class.
- A hidden page sends everything pending at once. Each batch carries the count of events dropped since the last accepted batch.
- A 401, 403 or 409 response stops collection for the page. A 429 pauses it for one minute.

## Modules

- [BrowserTelemetry.ts](src/BrowserTelemetry.ts): `install`, batching and delivery.
- [Requests.ts](src/Requests.ts): `observe`, `make` and the page's sample buffer `page`.
- [CaughtErrors.ts](src/CaughtErrors.ts): `onCaughtError`, `make` and the page's queue `page`.
- [Histogram.ts](src/Histogram.ts): `route` replaces identifier segments with `:id`, and `aggregate` builds the histograms.
- [Errors.ts](src/Errors.ts): `observeErrors` reduces exceptions to categories and same-origin asset locations.
- [Performance.ts](src/Performance.ts): `observePerformance` collects final web vitals and navigation timings.

## Upload source maps

Set `REVISION` and a private `ERROR_MAPS` destination, then run `pnpm --filter @envoyos/telemetry-browser upload-maps`. The [publisher](../../scripts/fixtures/PublishMaps.ts) reads `dist/telemetry-maps/<revision>`.

## Test

```sh
pnpm vitest run --project packages packages/telemetry-browser
```

To check a running app, watch `/telemetry/browser` in the browser's network panel.
