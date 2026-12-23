---
"@envoyos/runtime": minor
---

The app server checks its build and readiness, and several helpers take new arguments.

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
