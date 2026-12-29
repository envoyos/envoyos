# @envoyos/react

## 0.1.0-beta.6

### Patch Changes

- @envoyos/sdk@0.1.0-beta.6

## 0.1.0-beta.5

### Patch Changes

- @envoyos/sdk@0.1.0-beta.5

## 0.1.0-beta.4

### Patch Changes

- @envoyos/sdk@0.1.0-beta.4

## 0.1.0-beta.3

### Minor Changes

- e019aab: New `@envoyos/react/References` resolves references in the browser. `make(resolve)` builds one keyed atom per reference, and lookups made within 10 ms share a request of up to 50 references. `useReference(atoms, reference)` returns a `ReferenceView`: `loading`, the resolution's state with its title, app, icon, link and stale mark, or `unavailable` when the request failed. `appResolve({ baseUrl, csrf })` resolves through the app's own backend at `/api/envoyos/references/resolve`, which `@envoyos/runtime/References` serves. Render the view with `ReferenceChip` from `@envoyos/ui/reference-chip`.
- e019aab: Grant queries, mutations and live streams share one HTTP client, and a preview can feed the same live code.
  
  - **Breaking:** `session` is gone from `@envoyos/react/Runtime`. Call `session` from `@envoyos/sdk/Client` and provide an `HttpClient`.
  - **Breaking:** `useLive` moved from `@envoyos/react/Runtime` to `@envoyos/react/Live`.
  - **Breaking:** `subscribe` from `@envoyos/react/Live` needs an `HttpClient` for its session recheck. Mount the stream through the new `httpRuntime` from `@envoyos/react/Runtime`, which builds the fetch client once per registry. `useLive` already does.
  - `liveSourceAtom` and `LiveSource` in `@envoyos/react/Live` set where live messages come from. A preview puts its simulated stream there, and the code that reads the stream stays the same.
  - A live stream no longer forces a refresh every 30 seconds. The server sends one after registration, after each reconnect and after any gap. A session recheck that answers 403 now ends access, as 401 does.
  - `createRuntime` takes optional `initialValues`, to seed atoms the launch already read so their first mount makes no request.
  - `@envoyos/react/Runtime` re-exports `useAtomMount` and `useAtomSet`, and adds `launchMark`, which marks a launch stage once per navigation.
  - `readInstallation` in `@envoyos/react/Branding` decodes the embedded installation text. Malformed text is reported through `reportError` and read as missing, so the page still boots. Without installation data, `origins` keep the page's scheme and include a `uikit` origin.
  - The update from `usePreference` returns a `Result`. In JSON mode, text that is not JSON leaves the stored value unchanged and fails with the `SchemaError` instead of throwing.
  - `replica` from `@envoyos/react/Sync` reads paged pulls. Its `pull` transport receives a `Pull` with an optional `page` and must send it on. A reset replaces the local documents only after its last page. The replica now keeps one record per document and queued edit in `envoyos.sync` version 2, and opening it drops a beta.2 replica, including edits still queued there. The `State` type is exported.
  - The `effect` and `@effect/atom-react` peers accept any `4.2` patch from `4.2.1`.
  
  Affected: `@envoyos/react/Runtime#session`, `@envoyos/react/Runtime#useLive`, `@envoyos/react/Live#subscribe`, `@envoyos/react/Runtime#createRuntime`, `@envoyos/react/Preferences#usePreference`, `@envoyos/react/Sync#replica`.

### Patch Changes

- 0132a93: `useSession` returns the actor's id as a `PrincipalId`, as in `@envoyos/sdk/Session`.
  
  Affected: `@envoyos/react/Runtime#useSession`.
- d0c41c4: Reference chips match each answer to its chip by the reference it echoes, so a resolver that reorders or drops answers can no longer show one record's title on another. A chip reads its reference again when the window regains focus.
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

- @envoyos/sdk@0.1.0-beta.1

## 0.1.0-beta.0

### Minor Changes

- 3fc9b7c: Generate a standalone Journal with a PostgreSQL API and optional React interface. Separate the app libraries from private host features and verify them in an isolated install.
- 9d222e8: Run installed migrations separately from the application. Add versioned object, sharing, processing, search, cache, offline sync and archive contracts. Generate a Journal application and verify an isolated application restore.
- 19f3531: Distribute five version-matched libraries with compiled exports, declarations and npm provenance. Verify signed archive integrity before promoting a release channel.
- cb33b7e: Declare model roles, use scoped accounts and run approved agents through an installed session. Generate Journal with optional writing tools and a GitHub issue reader.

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
