# @envoyos/api

## 0.1.0-beta.6

### Patch Changes

- 405375e: Home opens with your apps, their icons and your picture in place, instead of drawing the default desktop first and changing it a moment later. Console opens with your workspace name and picture too. Browsers now keep the picture and the app icons between visits.
- @envoyos/protocol@0.1.0-beta.6
  - @envoyos/sdk@0.1.0-beta.6

## 0.1.0-beta.5

### Minor Changes

- d06d015: MCP clients can ask about EnvoyOS itself: your apps, runs, logs, metrics, storage and backups, read-only. The approval page says what a client may read and change, and a client gets the result of a call you approve without asking again. Connect a client once more to give it the new tools. A call with wrong input now says so instead of "Operation unavailable".
- d06d015: Set everything up once. After the owner account, setup offers file storage, backups, AI, Telegram, Axiom and your first apps on one page each. Every step can wait, and the same forms are in Settings, Services. A key is checked with its provider before it is saved.
- d06d015: Stay signed in. An owner session lasts 90 days from its last use, and a sign-in counts as recent for 15 minutes. Fewer changes ask for a recent one. When one does, confirm with your passkey or password in a small dialog and the change goes through by itself.

### Patch Changes

- a4beb65: A model you add now works for installed apps at once. Before, it refused their requests until you allowed confidential data by hand. The Smart and Fast models you pick under Another model now reach your apps too.
- 6fe3025: Files an installed app stores no longer show up as failed deliveries in Monitoring.
- 7d5a2b1: Installed apps can use every AI provider again. Core refused tools whose schema holds a pattern, and Anthropic and OpenAI refused the schemas of structured answers.
- Updated dependencies [d06d015]
- Updated dependencies [d06d015]
- Updated dependencies [d06d015]
  - @envoyos/protocol@0.1.0-beta.5
  - @envoyos/sdk@0.1.0-beta.5

## 0.1.0-beta.4

### Patch Changes

- Updated dependencies [299bbf5]
  - @envoyos/protocol@0.1.0-beta.4
  - @envoyos/sdk@0.1.0-beta.4

## 0.1.0-beta.3

### Minor Changes

- b633768: Agent run history (`/system/agents/runs` and each app's `/agents/runs`), MCP sessions and MCP invocations now return a page of 100 with a `before` cursor instead of a capped array.
- cde2bea: App link reviews now show each provider's publisher, flag a grant whose provider changed publisher (`previousPublisher`), and name the caller's publisher and `approval` on pending requests. App links report a new `blocked` status when the apps kill switch or a removed permission stops them.
- 34b3ac3: Add the `HomeOrigin` annotation, which marks the endpoints Home calls on the API host. Core builds Home's CORS allowlist from it, so Home's push enrolment, notification channels and browser telemetry now reach Core.
- 4c96243: Owner access changes now live in one place: `identityOwner` keeps only recovery codes and pairing review on Home, and the new `accessManagement` group serves passkeys, sessions, device tokens, vault rotation, invitations and owner shares under `/system/access`.
  
  Removed: the `identityOwner` endpoints `sessions`, `audit`, `passkeys`, `vault`, `shares`, `uploads`, `devices`, `invitations`, `share-create`, `share-revoke`, `passkey-remove`, `vault-rotate`, `terminate`, `vault-resume`, `binding-revoke`, `rotate`, `revoke`, `invite`, `email-invite`, `confirm`, `cancel`, `reset` and `disable`. Use the `dashboard` access endpoints, `/system/bindings/:id/revoke`, `/system/recovery/credentials/resume` or `accessManagement` instead.

### Patch Changes

- b0f96d1: Storage listings come in pages of 100 with a `before` cursor, and posting to a share link fails `QuotaExceeded` past its text and comment limits.
- 1e2bbf5: The event history and Home activity `next` cursors are now opaque positions instead of event IDs, so paging keeps working after retention deletes the event a page ended on. Pass `next` back unchanged as `before` or `cursor`.
- 6d1385b: Home's app list and handler list now carry each installed app's `manifest` id, so saved widget and quick capture choices survive a reinstall under another slug.
- 731e613: Add `GET /system/notifications/configured`, which says whether the server can send email, SMS, push and Telegram, so a client can explain a channel that would never deliver.
- 51c4818: Add `POST /<app>/notifications/push/renew` and its `PushRenewal` payload, so a service worker can move its push channel to a replaced subscription by proving the old one.
- d9b32ea: Owner search results no longer carry `count`, which only repeated the page length, each snippet shows the text around the first matched word, and `POST /system/search/models/retry` embeds a model's failed documents again.
- 1c87ff3: A webhook signing key in `WebhookRegistration` and the webhook rotate payload now decodes to a `Redacted` value (`RedactedSigningKey`), so a logged or traced request never shows it. Wrap the key with `Redacted.make` when you build one.
- a8c12d8: `GET /system/jobs` lists every active app's declared jobs next to Core's, each with the `app` that declares it, one job is now read at `/system/jobs/:app/:name`, and `GET /system/runs?status=unfinished` pages only the runs that have not finished.
- Updated dependencies [cde2bea]
- Updated dependencies [33b261d]
- Updated dependencies [fce9be7]
- Updated dependencies [92ed51c]
- Updated dependencies [92ed51c]
- Updated dependencies [92ed51c]
- Updated dependencies [c5eba27]
- Updated dependencies [7182f2b]
- Updated dependencies [ef9fe72]
- Updated dependencies [1ea5f24]
- Updated dependencies [b0f96d1]
- Updated dependencies [153913f]
- Updated dependencies [abb8582]
- Updated dependencies [51c4818]
- Updated dependencies [78a583c]
- Updated dependencies [a985de2]
- Updated dependencies [b298b8b]
- Updated dependencies [b0f96d1]
- Updated dependencies [0132a93]
- Updated dependencies [8d07fe1]
- Updated dependencies [1c87ff3]
  - @envoyos/protocol@0.1.0-beta.3
  - @envoyos/sdk@0.1.0-beta.3

## 0.1.0-beta.2

### Patch Changes

- Updated dependencies [347b790]
- Updated dependencies [8f26505]
- Updated dependencies [96cd927]
- Updated dependencies [dd4c97f]
  - @envoyos/sdk@0.1.0-beta.2
  - @envoyos/protocol@0.1.0-beta.2

## 0.1.0-beta.1

### Patch Changes

- @envoyos/protocol@0.1.0-beta.1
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
  - @envoyos/protocol@0.1.0-beta.0
