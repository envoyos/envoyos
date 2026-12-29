# @envoyos/runtime

## 0.1.0-beta.6

### Patch Changes

- 405375e: Home opens with your apps, their icons and your picture in place, instead of drawing the default desktop first and changing it a moment later. Console opens with your workspace name and picture too. Browsers now keep the picture and the app icons between visits.
- @envoyos/sdk@0.1.0-beta.6

## 0.1.0-beta.5

### Patch Changes

- d06d015: Stay signed in. An owner session lasts 90 days from its last use, and a sign-in counts as recent for 15 minutes. Fewer changes ask for a recent one. When one does, confirm with your passkey or password in a small dialog and the change goes through by itself.
- @envoyos/sdk@0.1.0-beta.5

## 0.1.0-beta.4

### Patch Changes

- @envoyos/sdk@0.1.0-beta.4

## 0.1.0-beta.3

### Minor Changes

- 41dfc98: The app server checks its build and readiness, and several helpers take new arguments.
  
  - `Server.health(app, verify, options)` now takes the database journal check and reports `ready: false` with `503` until the database and Core answer. `/health/live` answers `204` while the process runs.
  - `Server.web` is now a layer that verifies the built assets once at start and fails with `AssetError` when they do not match. Add the `assetDelivery()` Vite plugin to the build. Responses carry an `ETag` and answer `304` and range requests, and hashed assets are served from brotli and gzip sidecars.
  - `Cache.make(app, capacity, ttlMs)` takes the manifest first and refuses a resource of another app. `invalidate` drops every cached entry of one resource, even while a load is running.
  - `Portability.plan` drops `installation` from the target and needs `availableBytes`, `allowImport` and `accepts`. Records match by manifest id, so an archive imports into a later installation of the same app.
  - `Sync.pull` takes `{ window, limit }` instead of `window` and returns at most 500 documents with `next`. `Sync.migration` adds `outcome` to `sync_receipts`, and a replayed conflict stays a conflict.
  - `InstalledSession.check` returns `Check`, and `invoke` and `check` can fail with a typed `Refusal`, such as `Missing` or `Conflict`.
  - `@envoyos/runtime/Live` adds `make`, which publishes local invalidations after a commit and refreshes subscribers when Core pushes a revocation.
  - `Storage` adds `list`, `download`, `preview`, `abort`, `readStream` and `uploadStream`. `Connections` adds `account`, `setup`, `status` and `resume`, and `Notifications` adds `preferences`.
  - The database pool defaults to 3 connections, and each statement times out after 15 seconds, or 5 minutes in a migration.
  - The `effect` peer range is now `>=4.2.1 <4.3.0`.
  
  Affected: `@envoyos/runtime/Server#health`, `@envoyos/runtime/Server#web`, `@envoyos/runtime/Cache#make`, `@envoyos/runtime/Portability#plan`, `@envoyos/runtime/Sync#pull`, `@envoyos/runtime/Installed#InstalledSession`.
- 41dfc98: Apps can now work with other installed apps through Core, each under a link the owner granted.
  
  - `@envoyos/runtime/Apps` calls another app's provided operations as the request's owner. `Apps.call` starts a call, or joins the run an earlier call with the same `key` started, and waits up to 25 seconds (`maximumWaitMs`). `inspect` reads the run and `cancel` asks the provider to stop it. Provide `Apps.layer` over the installed session. The app must declare `apps.call`.
  - `Worker.call` makes the same call from a job, under the run's lease. Reuse `key` across attempts so a retried run joins its earlier call.
  - `@envoyos/runtime/Intents` adds `create`, which makes an intent for the signed-in owner and returns where to send the owner's browser in Home.
  - `Storage.handoff` hands one file version to another app as a one-use token, valid for ten minutes. The recipient calls `Storage.adopt` with it.
  - `@envoyos/runtime/References` answers and asks for reference resolution. Mount `resolver` for Core's signed batch for the app's own records. `resolve` resolves up to 50 references for the signed-in person. `routes` serves `POST /api/envoyos/references/resolve` to the app's frontend behind `protect`.
  - `Sharing.publishDocument`, `listDocuments` and `revokeDocument` share one revision of a record as a document. `documentResolver` answers Core's signed request for one shared record.
  - `Search.query` searches the kinds the owner granted, `Search.backlinks` reads links to a record, and `Events.read` reads one page of granted app events.
- 41dfc98: Jobs can be submitted durably, scheduled and run as replayable steps.
  
  - `Worker.Work` now takes the handler's error type first: `Work<R>` becomes `Work<E, R>`, and `Worker.run` keeps both.
  - `@envoyos/runtime/Outbox` commits a job submission in the same SQL transaction as the domain change. Append `Outbox.migration` to the app's migrations, call `enqueue` inside the transaction and run `Outbox.run` in the worker scope. `inspect`, `retry`, `once` and `prune` cover review, replay-safe local effects and cleanup.
  - `@envoyos/runtime/Workflow` runs replayable steps inside a worker: `step`, `deduplicated`, `external` and `delayUntil`. A step that cannot finish fails with `StepFailure`.
  - `Jobs.schedule` delivers a job once at a UTC instant, and `Jobs.recurring` registers a calendar or interval schedule. `previewSchedule`, `replaceSchedule`, `inspectSchedule` and `cancelSchedule` manage them.
  
  Affected: `@envoyos/runtime/Worker#Work`.

### Patch Changes

- 7182f2b: Core now signs decisions, document requests and reference requests with a proof key derived from the app credential (`proofKeyDomain` in `@envoyos/sdk/Installation`) instead of the credential digest it stores, so a copy of Core's database can no longer sign them. Update `@envoyos/runtime` and redeploy each app so Core enrolls it again. App restores send the derived key as `proofKey`.
- 1ea5f24: A job can fail with a reason its caller sees: fail the handler with `JobFailed` from `@envoyos/runtime/Worker`, and an MCP client receives the first 1 KiB of the message as a tool error, without a retry. The worker `Fail` command carries it as `message` (`Jobs.FailureMessage`).
- b0f96d1: `storage.adopt` takes `{ intent }` to adopt the file an intent delivered.
  
  Affected: `@envoyos/runtime/Storage#adopt`.
- 9b72f7e: An app starts faster: `Server.web` reads and hashes its built assets concurrently when it verifies them.
- 0132a93: Share one watch to Core per process, and give jobs and subscribers the calls they were missing.
  
  - `installed` returns `signals`. Pass them to `Devices.make(manifest, signals)` or `Devices.layer(manifest, signals)`, which no longer open a second watch.
  - `failureStatus` is exported from `@envoyos/runtime/Installed`. It maps each installed session failure to its HTTP status.
  - `Events.catchUp` reads every waiting page of events from a stored cursor. Call it when a subscriber resumes.
  - A job can now index and query search, read backlinks and events, read notification preferences and resolve references.
  - `Storage.read`, `remove`, `readPart`, `download`, `preview`, `handoff` and `readStream` take the file's `ObjectId`. `background` takes the owner's `PrincipalId`.
  
  Affected: `@envoyos/runtime/Devices#make`, `@envoyos/runtime/Devices#layer`, `@envoyos/runtime/Installed#installed`, `@envoyos/runtime/Storage#read`, `@envoyos/runtime/Storage#readStream`.
- a1e28bd: The job outbox delivers an intent enqueued in the same process at once, and an idle app now polls its outbox once a minute instead of every 5 seconds.
- bcb2b61: `Server.server` now caps request bodies at 8 MiB (`Server.maxBodySize`) and answers `413` above it, and gives clients 30 seconds for headers and 2 minutes for the whole request. Provide `HttpIncomingMessage.MaxBodySize` around a route that needs another limit.
- Updated dependencies [33b261d]
- Updated dependencies [92ed51c]
- Updated dependencies [92ed51c]
- Updated dependencies [92ed51c]
- Updated dependencies [7182f2b]
- Updated dependencies [ef9fe72]
- Updated dependencies [1ea5f24]
- Updated dependencies [b298b8b]
- Updated dependencies [b0f96d1]
- Updated dependencies [0132a93]
  - @envoyos/sdk@0.1.0-beta.3

## 0.1.0-beta.2

### Patch Changes

- 347b790: Keep recovery objects isolated, preserve app grants and owner alerts, and process agent events that commit out of order. Bound worker retries by the confirmed lease. Fix Home shortcuts, Console links, Share upload recovery, CLI subdomain checks and scheduled update retries.
  
  Separate request budgets by client and traffic type. Keep background failures identifiable in exported logs, make device revocation safe to repeat, and page through access and audit records in time order.
  
  Keep Console signed in after refused actions and return Google consent to Accounts. Retry Telegram registration in the background, pause stale agent triggers and keep other telemetry panels running if one fails. Limit file processing retries, render PDFs before OCR and handle disabled scanning consistently. Select the latest recovery point for scheduled verification and rehearsals.
  
  Respect per-file Google Drive grants. Rediscover existing Drive targets to refresh their permissions. Restore encrypted host settings on startup and serve the same Home branding with the matching web image.
  
  Keep Home preferences visible during refresh failures and reconnect live updates after transient outages. Preserve sessions during app health changes. Isolate refused worker leases and report invalid job outputs with the new Rejected worker error.
  
  Release expired storage reservations and wait for external search deletions before purging apps. Send an alert when a budget blocks a request. Retry agent turns only after failures classified as uncharged. Stop automatic updates from repeatedly trying the same failed version.
  
  Group repeated integration failures while an alert is unread. Retry webhooks when the connection fails before delivery. Telegram now shows counts on /home in place of /brief and accepts one choice per message. MCP audit records preserve the outcome of work already started.
- Updated dependencies [347b790]
- Updated dependencies [8f26505]
- Updated dependencies [96cd927]
- Updated dependencies [dd4c97f]
  - @envoyos/sdk@0.1.0-beta.2

## 0.1.0-beta.1

### Patch Changes

- 740ab28: Allow sign-in through the reserved home subdomain when the installation uses a separate landing page.
- @envoyos/sdk@0.1.0-beta.1

## 0.1.0-beta.0

### Minor Changes

- 13e6993: Declare versioned jobs, events, tools, notification categories and Telegram commands. Run workers over authenticated outbound leases. Generate Journal with durable event publication and idempotent job receipts.
- 3fc9b7c: Generate a standalone Journal with a PostgreSQL API and optional React interface. Separate the app libraries from private host features and verify them in an isolated install.
- 9d222e8: Run installed migrations separately from the application. Add versioned object, sharing, processing, search, cache, offline sync and archive contracts. Generate a Journal application and verify an isolated application restore.
- ec2c03d: Sign and review application releases, deploy them independently and authorize each request against current installation grants. Use Home for passkey sign-in and Console for access, naming and audit history.
- 19f3531: Distribute five version-matched libraries with compiled exports, declarations and npm provenance. Verify signed archive integrity before promoting a release channel.
- cb33b7e: Declare model roles, use scoped accounts and run approved agents through an installed session. Generate Journal with optional writing tools and a GitHub issue reader.
- 21c934b: Use signed installations for all applications. Declare periodic jobs and optional worker permissions. Support owner-scoped background operations and split Drizzle migrations at statement boundaries.

### Patch Changes

- Updated dependencies [74a4032]
- Updated dependencies [6ed9021]
- Updated dependencies [13e6993]
- Updated dependencies [3fc9b7c]
- Updated dependencies [9d222e8]
- Updated dependencies [ec2c03d]
- Updated dependencies [19f3531]
- Updated dependencies [cb33b7e]
- Updated dependencies [21c934b]
  - @envoyos/sdk@0.1.0-beta.0
