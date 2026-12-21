# @envoyos/runtime

## Unreleased: sync paging and receipts

- Reset required: `sync_receipts` gains `outcome text NOT NULL CHECK (outcome IN ('accepted','conflict'))` in the `migration` string. There is no upgrade step. Under the beta reset policy, reset the app database so the edited migration runs again.
- `pull` returns at most 500 documents in revision order and sets `next` on a full page. Send the same cursor with `page: { generation, after: next }` for the next page, and store the last page's `cursor`. `pull` now takes `{ window, limit }` as its fourth argument.
- A conflicting `push` writes a receipt. Replaying it returns `Conflict` again, and reusing its operation ID with another payload fails with `ReusedOperation`.
- A cache load that races an invalidation returns its value without storing it, instead of failing with `AccessDenied`.
- A malformed worker claim reply backs off and claims again instead of ending `run`.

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
