# Application runtime

Run an independent Node application with scoped Effect Layers. Use the generated Journal server as a complete example.

- Provide `server` from `@envoyos/runtime/Server` to HttpRouter.serve. It listens on HOST and PORT, defaulting to 127.0.0.1 and 4100. Merge `health(application, verify(application.id, steps))` into the router. Local development without Core can pass `{ local: true }` as the third argument.
- Provide `database` from `@envoyos/runtime/Database` once at startup. Set DATABASE_URL to a dedicated PostgreSQL database with its own credentials. DATABASE_POOL_MAX defaults to 3 and accepts 1–64. The pool allows five seconds for connection and checkout, 60 seconds for idle connections and 15 seconds per statement. Migrations allow five minutes per statement.
- Run `migrate(application.id, steps)` from the migration process. Supply every trusted SQL step in order, starting at version 1. Append steps and leave old SQL unchanged. A transaction lock serializes concurrent starts. Divergent history fails startup. Never include transaction control or interpolated user input.
- Wrap protected operations with `runAuthorized` from `@envoyos/runtime/Session`. Provide the SDK Authority from an authenticated server session. The check matches installation, actor, app, operation, resource and expiry on every call. Never accept grants from request bodies.

## Readiness

Declare `database` in the signed manifest. Set `minimum` and `recommended` between 1 and 64. Count dedicated `listeners` and `workflows` inside the minimum. Leave at least one connection for requests. Set `requiresIssuer` when the first user request needs Core. Test real sign-in and reads under load before choosing the minimum.

`GET /health/live` returns 204 while HTTP responds. `GET /health` returns only id, version, format and ready. It returns 503 when a required check fails. Concurrent requests share a two-second cache. The journal check uses the application pool with a 1.2 second deadline. Core readiness runs alongside it with a 1.5 second deadline.

Managed containers set `ENVOYOS_PROBE_FILE=true`. Keep a writable private /tmp, a POSIX shell, cat, date and stat in the image. The runtime samples every 15 seconds. The private health file records pending borrowers and a timed checkout in milliseconds. A missing measurement is null. Docker checks the local ready flag every two seconds during startup and every 30 seconds thereafter. A flag older than 25 seconds fails. Public checks can detect failure within 3.5 seconds of a previously successful sample. Host inventory normally refreshes once a minute.

A single coordinator waits for all free slots. Each assignment renews independently. The worker requests two slots by default. When the worker has a database pool or DATABASE_POOL_MAX, it caps claims at half the connections left after listener and workflow reservations, rounded down with a minimum of one. A single free connection must serve both requests and jobs. Update Core before rebuilding the worker with this SDK.

Pass the same manifest object to the worker and HTTP layers. The worker reports its last exchange with Core. After a minute without contact the host reports it stopped. The optional `capabilities` callback reports observed AI and storage availability without sending test requests or spending credits.

## Installed applications

Acquire `installed(application)` from `@envoyos/runtime/Installed` with `FetchHttpClient.layer` once at startup, inside a scope that lives as long as the server, such as `Layer.effect` or `Effect.scoped` around the program. The scope holds the revocation watch and the telemetry buffer. Merge `auth.routes` into the server. Apply `routes.pipe(Layer.provide(auth.protect))` to every private API group. The public `web(application)` layer serves the Vite shell and assets from `dist/web`. Keep secrets and user content out of that directory. For deep links, pass `web(application, { history: ["/entries", "/settings"] })`. Only those paths and their children fall back to the index page.

Supply `ENVOYOS_ISSUER` (the HTTPS API origin), `ENVOYOS_ORIGIN` (the registered app origin), `ENVOYOS_INSTALLATION` (UUID) and `ENVOYOS_CREDENTIAL` (the server's enrolled secret). Preserve the public Host header at the proxy. Exclude callback query strings and authorization headers from logs.

The managed host selects `ENVOYOS_TRANSPORT=private`. Leave it unset for standalone installations to use public HTTPS. Never put a private address in `ENVOYOS_ISSUER`. The runtime derives its internal address from the installation UUID and verifies the public binding on replies. It refuses redirects and never retries an uncertain write over another route.

Core answers `Authorize` with a signed decision: the actor, the CSRF proof and every operation the actor may perform. The runtime verifies the proof with a key derived from `ENVOYOS_CREDENTIAL` and caches the decision for its TTL, at most 15 seconds, for requests of every method. Concurrent requests for one token share one call. A failed or mismatched reply is never cached. Authorization calls time out after five seconds. The runtime also holds one `Watch` stream open to Core. Core pushes a revocation when the installation's grants, its guests or its sessions change, and the runtime drops every cached decision, so the next request asks again. While the watch is down, the runtime drops decisions and retries with backoff up to every 30 seconds, and the TTL bounds revocation to 15 seconds. Worker calls allow 18 seconds, service calls up to three minutes and streamed model responses up to three minutes between lines.

Start at `/auth/login`. The runtime exchanges a single-use code at `/auth/callback` and sets a secure host-only cookie. Fetch `/auth/session` for the actor, revision and CSRF proof. Send the proof in `x-csrf` on same-origin writes. Every protected request reads the current decision. Open HTTP streams read it again on each pushed revocation and when it expires, and close when the actor or grant changes or the issuer cannot renew it. Reauthentication is required after an installation revision changes.

For routes that also accept application device tokens, use `yield* auth.owner` for the browser branch. It rejects guests and enforces the same cookie, host, origin and CSRF checks. Bind the returned value to `InstalledSession` on that request only. Interrupt streaming responses with its `revoked` effect, which completes when the stream must end. Never fall back to a device token after browser authentication fails.

Read `yield* InstalledSession` inside a protected route. Call `yield* current.check("intelligence.use", "drafting")` before each delegated operation and proceed only on `decision === "allow"`. The check is local: it allows an operation only when the manifest declares it and the current decision lists it, and makes no Core call while the decision is fresh. Core still checks every service call online. Validate resource ownership in the app as well. Only opt into `{ allowGuests: true }` after implementing resource isolation for invited users. Use `auth.protectWith(scope)` on every guest route. Plain `auth.protect` stays owner-only. Declare guest actions in `manifest.access.actions` and set `access.tester` only when the app can isolate and expire synthetic records. For a guest, use `InstalledSession.grant.workspace` for every record, export, cache and operation receipt. Deny an absent grant or a mismatched workspace selector. A refreshed grant may contain fewer actions. Recheck before deferred work. The [Notes starter](../../docs/development/standalone.md#try-workspace-access) demonstrates these rules.

## Publish a document

Declare a resource and request `sharing.documents`. In installed mode merge `documentResolver(resolve)` from `@envoyos/runtime/Sharing` into the router alongside the auth routes. Core posts signed version 1 requests to `/envoyos/document` at the registered HTTPS origin. Preserve the Host header and request body. The runtime verifies the installation, request signature and time. The reply is signed for the request nonce. No owner cookie or bearer token travels with it.

Read one eligible record using the resource name and UUID. Return `undefined` for missing, deleted or ineligible records. Return a plain title (1–200 characters), content (up to 100,000 characters) and the lowercase SHA-256 hex digest of `JSON.stringify([title, content])` as `revision`. Core allows two seconds. Avoid calls back into Core and release database connections before asking Core to publish.

For image previews, include `images` from `DocumentImages` in `@envoyos/sdk/Sharing`. Send one to four JPEGs as base64 strings without a URL prefix. Strip metadata and keep each preview within 16 megapixels and 350,000 base64 characters. Include the ordered images in the digest as `JSON.stringify([title, content, images])`. Omit `images` for text alone. Readers can save anything they see.

Use that same projection in your owner review. From an owner route call `publishDocument(resource, id, revision, options)` with an expiry in Unix milliseconds. Show the returned URL once. Keep the URL and passphrase out of logs. Use `listDocuments(resource, id)` for current links and comments and `revokeDocument(resource, id, shareId)` to withdraw a grant. See the [Notes walkthrough](../../docs/development/standalone.md#share-a-private-note).

## Offline sync and portability

Run migrations with a dedicated role. At startup call `verify(application.id, steps)` with the runtime role. It reads the migration ledger and rejects missing, changed or unexpected versions. Grant the runtime role only SELECT on that ledger.

Add `migration` from `@envoyos/runtime/Sync` as one numbered step. Each stream has one audience. Authorize every request before selecting a stream and derive the principal from the session. Validate document fields before `push`. Pass null as the first cursor to `pull`, then send the last durably saved cursor. Each response holds at most 500 documents. While `next` is set, pull again with the same cursor and `page: { generation, after: next }`, then save the last page's cursor. A reset replaces the snapshot once its last page arrives. Keep local edits until accepted. A conflict returns both versions, and replaying it returns a conflict again. A retry must reuse the same operation ID and content. Revoke a compromised login as well as its sync device.

`@envoyos/runtime/Portability` exports `pack`, `plan` and `restore`. Pass allowlisted fields only. Verify the archive’s source separately, since checksums detect corruption but cannot prove origin. Show conflicts before importing. Supply authorized replacements for foreign links, then recompute the review under a database transaction. Never restore a source grant. Each inline object can contain up to 1 MiB. Supply the current import permission as `allowImport`, the remaining quota as `availableBytes` and a pure `accepts(kind, content)` schema check. Read `bytesRequired` and `conflicts` from the plan. Refresh permissions, free space and occupied IDs before calling `restore`. The plan reserves no space.

## Installed data

Use `@envoyos/runtime/Search` to project the title, content and relative path of a declared resource kind. Write pending changes in the same local transaction as the document. Retry delivery until acknowledged. Send deletion markers with their revision. Always check the caller again when opening a result.

Create a process-local cache with `make<A>(capacity, ttlMs)` from `@envoyos/runtime/Cache`. Pass a resource reference, operation and variant to `read`, along with the local authorization and load effects. Every hit checks both the installation and the local permission. Use `purge` for one representation and `stats` for local counters. Call `invalidate(reference)` on withdrawal. It clears every cached revision and variant of that resource for all actors in the installation and rejects outstanding fills. The caller still owns local authorization.

## Local live updates

Create one `make(application)` from `@envoyos/runtime/Live` per API process. Declare each topic in the app manifest. After commit call `live.publish(reference, "note.updated")`. The process sends only a hint. Publish durable business events separately through the outbox.

In an installed route, return `live.subscribe(reference, "notes.read", current, after)`. Use a server-chosen reference and operation. The `current` effect must check local access and return the current revision or null if access ended. The runtime also checks access against the current decision on entry, on each wake-up, after each pushed revocation and after a minute without one. Issuer outages fail the stream. A denied grant ends it with `revoked`.

Reconnect with the last revision fetched through the authorized API. An absent cursor, gap, restart with changed data or missed local signal produces `refresh`. Fetch again on either a hint or a refresh. Drop the view on revocation. No broker or durable message history is required.

## Installed services

Import `services` from `@envoyos/runtime/Services`. Inside an authenticated app route, use `operation.pipe(Effect.provide(services))` with the current `InstalledSession`. The layer supplies the SDK intelligence, agent and connection services. Keep it scoped to the request. The issuer checks the installation and owner session on every call. Provider keys stay on the issuer.

## Application measurements

Wrap a protected operation with `work.pipe(observe("document.write"))` from `@envoyos/runtime/Telemetry`. Declare `telemetry.emit` as optional. Without an installed session, the wrapper skips reporting. The wrapper only queues the timing: one buffer per process holds up to 512 measurements and sends them to Core in batches of up to 64 about a second apart, so a response never waits for Core. A full buffer or a failed batch increments `application_telemetry_dropped_total` and preserves the operation result. Core accepts measurements with the app credential alone, for owners and guests alike, and keeps its limit of 240 per installation per minute.

## Background jobs

Use [durable schedules](../../docs/execution/scheduling.md#schedule-from-an-app) for one-off reminders and recurring work. Core holds the timer and supplies the original scheduled instant to the worker.

Use `submit({ job, version, key, input })`, `inspect(id)` and `cancel(id)` from `@envoyos/runtime/Jobs` inside an owner session. Retry a lost response with the same key and payload. Run `run(manifest, handlers, capacity)` from `@envoyos/runtime/Worker` with the installation’s backend configuration and `FetchHttpClient.layer`. Give each declared job an Effect function returning JSON.

See [workflow receipts](../../docs/execution/workflow-receipts.md) for transactional submission, resumable steps and owner recovery after an uncertain send.

A handler may receive the same assignment ID with a later generation. Commit its receipt alongside the mutation. For approved notifications and events use `service(assignment, capability, resource, payload)` with a stable deduplication key. The issuer rechecks the current lease and grant before accepting the operation. See [worker controls](../../docs/execution/workers.md#run-an-installed-application-worker).

Every job runs with its own `InstalledSession`. Provide `services` inside the handler to use an assigned model. Declare `intelligence.use` on the app and the job. Streaming requires a role with streaming enabled. Wait for the completed frame before acting on a tool proposal. Losing the lease interrupts the handler. An unhandled service denial ends the current job without retrying. The worker continues claiming jobs. A refused renewal ends only that job. Output that breaks the declared output schema fails the run without a retry and is logged as an error. An outage or a malformed claim reply makes the worker back off and claim again. A refused claim ends `run` with `Denied`, and a manifest mismatch with `Configuration`. The starter supervises the worker and the outbox dispatcher separately: it retries each failure with a backoff of up to one minute, and lets a `Configuration` or `Rejected` failure end the process so the container restarts. Preserve the request key across retries.

## Browser builds

Import `assetDelivery` from `@envoyos/runtime/Server` in the Vite config and add `assetDelivery()` to its plugins. Use the default hashed output names and a flat `assets/` directory. The plugin adds a small same-origin recovery script and writes `dist/web/asset-manifest.json`. Ship the entire directory read-only. The server checks sizes and SHA-256 hashes at startup. A missing or mixed build stops startup. Roll back the whole directory with the server image.

Only emitted versioned assets get a year of immutable caching. Public files copied into the build revalidate, even if their names look hashed. A missing asset returns 404. History routes serve HTML only for extensionless paths. Keep API responses private and set `Cache-Control: no-store` on session and personal data.

A failed lazy import probes the current release. A clean tab can reload once per minute when the release changed. After an input or change event, offline or with storage disabled, the tab offers a manual refresh. Save edits before refreshing. The runtime stores only a reload timestamp.
