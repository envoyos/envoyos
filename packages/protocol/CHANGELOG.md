# @envoyos/protocol

## 0.1.0-beta.6

### Patch Changes

- @envoyos/sdk@0.1.0-beta.6

## 0.1.0-beta.5

### Minor Changes

- d06d015: MCP clients can ask about EnvoyOS itself: your apps, runs, logs, metrics, storage and backups, read-only. The approval page says what a client may read and change, and a client gets the result of a call you approve without asking again. Connect a client once more to give it the new tools. A call with wrong input now says so instead of "Operation unavailable".
- d06d015: Set everything up once. After the owner account, setup offers file storage, backups, AI, Telegram, Axiom and your first apps on one page each. Every step can wait, and the same forms are in Settings, Services. A key is checked with its provider before it is saved.
- d06d015: Stay signed in. An owner session lasts 90 days from its last use, and a sign-in counts as recent for 15 minutes. Fewer changes ask for a recent one. When one does, confirm with your passkey or password in a small dialog and the change goes through by itself.

### Patch Changes

- @envoyos/sdk@0.1.0-beta.5

## 0.1.0-beta.4

### Minor Changes

- 299bbf5: The app catalog offers the newest Tide release, without waiting for an EnvoyOS release. The host looks every six hours, checks the publisher's signature and keeps the bundled release as the offer when it can't reach GitHub or the newest one needs a newer platform. Catalog rows no longer carry `refresh`.

### Patch Changes

- @envoyos/sdk@0.1.0-beta.4

## 0.1.0-beta.3

### Minor Changes

- cde2bea: App link reviews now show each provider's publisher, flag a grant whose provider changed publisher (`previousPublisher`), and name the caller's publisher and `approval` on pending requests. App links report a new `blocked` status when the apps kill switch or a removed permission stops them.
- fce9be7: Automation rules now name apps by manifest id and give every step an `id` that later steps reference, and the inventory lists each app's publisher and each operation's risk and approval.
- 153913f: App update candidates say why they are held in `blocked`, updates record per-app `failures` instead of `paused`, and operator refusals share one `OperatorFailure` envelope.

### Patch Changes

- 33b261d: Automation rules name apps by manifest id and steps by id, and event deliveries keep the provider's revision.
  
  - `Automation.Rule.source` and an `operation` step's `app` are manifest ids, not installation ids. Saving a rule pins each app's publisher, so a reinstall keeps the rule and another publisher's app with the same id never matches it.
  - Every step has an `id`. A later step reads an earlier step's output as `<id>.<field>`, so reordering steps keeps what each reference names.
  - An `approval` step notifies the owner. Its window bounds when the rest of the rule may start.
  - An event delivery's `resource.revision` is the revision the provider published. Deliveries can arrive in any order and more than once, so deduplicate by `event`.
- c5eba27: Browser telemetry now reports render errors that an error boundary caught: pass `onCaughtError` from `@envoyos/telemetry-browser/CaughtErrors` to `createRoot`. `install` takes the caught-error queue as a fifth argument and no longer returns `capture`. A hidden page sends every pending event at once, and each batch carries a `dropped` count of the events the page lost.
- 7182f2b: Core now signs decisions, document requests and reference requests with a proof key derived from the app credential (`proofKeyDomain` in `@envoyos/sdk/Installation`) instead of the credential digest it stores, so a copy of Core's database can no longer sign them. Update `@envoyos/runtime` and redeploy each app so Core enrolls it again. App restores send the derived key as `proofKey`.
- b0f96d1: App links have a `files` kind.
- abb8582: Add `PushMessage`, the versioned web push payload Core sends to Home: a title, text, link and urgency.
- 51c4818: Add `POST /<app>/notifications/push/renew` and its `PushRenewal` payload, so a service worker can move its push channel to a replaced subscription by proving the old one.
- 78a583c: Accept web push subscriptions from Edge on Windows, whose WNS endpoints carry a query string.
- a985de2: `RetentionPolicy` refuses a policy that keeps runs for fewer days than activity, because a tool flow could then repeat an old event.
- 8d07fe1: Share sessions now stay open while the recipient uses the link: each request extends the session by 15 minutes, up to 12 hours and never past the link's expiry. An access check returns the session's new end as `expiresAt`.
- 1c87ff3: A webhook signing key in `WebhookRegistration` and the webhook rotate payload now decodes to a `Redacted` value (`RedactedSigningKey`), so a logged or traced request never shows it. Wrap the key with `Redacted.make` when you build one.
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

- Updated dependencies [347b790]
- Updated dependencies [8f26505]
- Updated dependencies [96cd927]
- Updated dependencies [dd4c97f]
  - @envoyos/sdk@0.1.0-beta.2

## 0.1.0-beta.1

### Patch Changes

- @envoyos/sdk@0.1.0-beta.1

## 0.1.0-beta.0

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
