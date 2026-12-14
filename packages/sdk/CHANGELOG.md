# @envoyos/sdk

## 0.1.0-beta.2

### Patch Changes

- 347b790: Keep recovery objects isolated, preserve app grants and owner alerts, and process agent events that commit out of order. Bound worker retries by the confirmed lease. Fix Home shortcuts, Console links, Share upload recovery, CLI subdomain checks and scheduled update retries.
  
  Separate request budgets by client and traffic type. Keep background failures identifiable in exported logs, make device revocation safe to repeat, and page through access and audit records in time order.
  
  Keep Console signed in after refused actions and return Google consent to Accounts. Retry Telegram registration in the background, pause stale agent triggers and keep other telemetry panels running if one fails. Limit file processing retries, render PDFs before OCR and handle disabled scanning consistently. Select the latest recovery point for scheduled verification and rehearsals.
  
  Respect per-file Google Drive grants. Rediscover existing Drive targets to refresh their permissions. Restore encrypted host settings on startup and serve the same Home branding with the matching web image.
  
  Keep Home preferences visible during refresh failures and reconnect live updates after transient outages. Preserve sessions during app health changes. Isolate refused worker leases and report invalid job outputs with the new Rejected worker error.
  
  Release expired storage reservations and wait for external search deletions before purging apps. Send an alert when a budget blocks a request. Retry agent turns only after failures classified as uncharged. Stop automatic updates from repeatedly trying the same failed version.
  
  Group repeated integration failures while an alert is unread. Retry webhooks when the connection fails before delivery. Telegram now shows counts on /home in place of /brief and accepts one choice per message. MCP audit records preserve the outcome of work already started.
- 8f26505: Fix Axiom queries and metric labels. Show live process health, error counts and external recovery evidence in Console. Reduce idle CPU with lightweight readiness checks and adaptive queue polling.
- 96cd927: Restore signed-in Home layouts across sessions, preserve pending edits through reloads and accept larger preferences. Show a launch screen while the desktop loads and reuse cached branding images.
- dd4c97f: Allow deployment defaults for Home, Console and Share. Make production request logging, HTTP limits, execution settings and host resources configurable.

## 0.1.0-beta.1

No changes in this release.

## 0.1.0-beta.0

### Minor Changes

- 74a4032: Web applications can declare desktop shortcuts, search commands and text widgets in their signed release. Home lists these links while the installation is active and healthy.
- 6ed9021: Web apps can publish metrics, trends, lists and groups of shortcuts alongside text widgets. Home renders signed widget content and opens links at the app's registered origin.
- 13e6993: Declare versioned jobs, events, tools, notification categories and Telegram commands. Run workers over authenticated outbound leases. Generate Journal with durable event publication and idempotent job receipts.
- 3fc9b7c: Generate a standalone Journal with a PostgreSQL API and optional React interface. Separate the app libraries from private host features and verify them in an isolated install.
- 9d222e8: Run installed migrations separately from the application. Add versioned object, sharing, processing, search, cache, offline sync and archive contracts. Generate a Journal application and verify an isolated application restore.
- ec2c03d: Sign and review application releases, deploy them independently and authorize each request against current installation grants. Use Home for passkey sign-in and Console for access, naming and audit history.
- 19f3531: Distribute five version-matched libraries with compiled exports, declarations and npm provenance. Verify signed archive integrity before promoting a release channel.
- cb33b7e: Declare model roles, use scoped accounts and run approved agents through an installed session. Generate Journal with optional writing tools and a GitHub issue reader.
- 21c934b: Use signed installations for all applications. Declare periodic jobs and optional worker permissions. Support owner-scoped background operations and split Drizzle migrations at statement boundaries.
